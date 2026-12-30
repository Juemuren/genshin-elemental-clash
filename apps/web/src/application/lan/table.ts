import {
  deputiesFor,
  draftLocalMatch,
  type Seating,
} from "@gec/content/mode-setup";
import { modeTemplates } from "@gec/data/modes";
import { requireAt } from "@gec/engine/types";
import { z } from "zod";
import { command, type Frame, networkMatch } from "./duel";

export const modes = ["单挑模式", "弑神模式", "身份模式", "国战模式"] as const;
type Mode = (typeof modes)[number];
function definition(mode: Mode) {
  const value = modeTemplates.get(mode);
  if (!value) throw new Error(mode);
  return value;
}
export function sizes(mode: Mode) {
  const [min, max] = definition(mode).阵营.人数;
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}
function groups(mode: Mode, count: number) {
  return (
    definition(mode).阵营.控制分配?.[count] ??
    Array.from({ length: count }, (_, i) => [i + 1])
  );
}
const index = z.int().nonnegative();
const operation = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("configure"),
    mode: z.enum(modes),
    count: index,
  }),
  z.strictObject({ kind: z.literal("seating"), random: z.boolean() }),
  z.strictObject({ kind: z.literal("move"), to: index }),
  z.strictObject({
    kind: z.literal("reply"),
    from: index,
    accept: z.boolean(),
  }),
  z.strictObject({ kind: z.literal("start") }),
  z.strictObject({
    kind: z.literal("pick"),
    seat: index,
    name: z.string(),
    deputy: z.string().optional(),
  }),
  z.strictObject({
    kind: z.literal("play"),
    seat: index,
    submission: index.optional(),
    input: command,
  }),
  z.strictObject({ kind: z.literal("return") }),
]);
export type Operation = z.infer<typeof operation>;
export const request = z.strictObject({
  version: index,
  round: index,
  phase: index,
  op: operation,
});
type Swap = { from: number; to: number };
type Match = Awaited<ReturnType<typeof networkMatch>>;
function draft(mode: Mode, players: number[], seed: number, seating: Seating) {
  const count = players.length;
  const setup = draftLocalMatch(
    definition(mode),
    count,
    0,
    seed,
    undefined,
    seating,
  );
  const owners = setup.seats.map(({ player }) =>
    requireAt(players, player, "联机玩家"),
  );
  const picks = new Map<number, string>();
  const deputies = new Map<number, string>();
  let phase = 0;
  function active(seat: number) {
    if (picks.has(seat)) return false;
    if (mode === "弑神模式") return seat === phase;
    return mode !== "身份模式" || (phase === 0 ? seat === 0 : seat > 0);
  }
  function choices(seat: number) {
    // 同时选角时，其它玩家的确认不能改变本人的候选。
    const used = new Set(mode === "弑神模式" ? picks.values() : []);
    const lord = picks.get(0);
    if (mode === "身份模式" && lord) used.add(lord);
    return setup.options(seat, used);
  }
  function project(id: number) {
    return owners.map((owner, seat) => {
      const mine = owner === id;
      const shared = mode === "弑神模式" && phase > 0;
      return {
        owner,
        role:
          mode === "身份模式" && !mine && seat !== 0
            ? undefined
            : requireAt(setup.seats, seat, "选角座位").label,
        confirmed: picks.has(seat),
        character:
          mine || shared || (mode === "身份模式" && seat === 0)
            ? picks.get(seat)
            : undefined,
        active: active(seat),
        choices: active(seat) && (mine || shared) ? choices(seat) : [],
      };
    });
  }
  function pick(id: number, seat: number, name: string, deputy?: string) {
    if (owners[seat] !== id || !active(seat) || !choices(seat).includes(name))
      return false;
    if (requireAt(setup.seats, seat, "选角座位").paired) {
      if (!deputy || !deputiesFor(name, choices(seat)).includes(deputy))
        return false;
      deputies.set(seat, deputy);
    } else if (deputy !== undefined) return false;
    picks.set(seat, name);
    if (!owners.some((_, i) => active(i))) phase++;
    return true;
  }
  function finish() {
    return {
      玩家人数: count,
      座位: setup.seats.map(({ role }, i) => {
        const character = picks.get(i);
        if (!character) throw new Error("Missing selection");
        return { role, character, deputy: deputies.get(i), local: i === 0 };
      }),
    };
  }
  return {
    pick,
    project,
    finish,
    owners,
    phase: () => phase,
    complete: () => picks.size === owners.length,
  };
}

export function createTable(random: () => Promise<number>) {
  let randomSeats = false;
  let mode: Mode = "单挑模式";
  let seats: (number | null)[] = [0, null];
  let swaps: Swap[] = [];
  let version = 0,
    round = 0;
  type Stage =
    | { kind: "lobby" }
    | { kind: "selecting"; selection: ReturnType<typeof draft> }
    | { kind: "match"; owners: number[]; match: Match; phase: number };
  let stage: Stage = { kind: "lobby" };
  const offline = new Set<number>();
  const players = () => seats.filter((id) => id !== null);
  const available = () => stage.kind === "lobby" && seats.includes(null);
  function clear(...changed: number[]) {
    swaps = swaps.filter(
      ({ from, to }) => !changed.includes(from) && !changed.includes(to),
    );
  }
  function join(id: number) {
    if (!available() || seats.includes(id)) return false;
    seats[seats.indexOf(null)] = id;
    version++;
    return true;
  }
  function reset() {
    seats = seats.map((id) => (id !== null && offline.has(id) ? null : id));
    offline.clear();
    stage = { kind: "lobby" };
    swaps = [];
    version++;
  }
  function leave(id: number) {
    const at = seats.indexOf(id);
    if (at < 0) return;
    offline.add(id);
    if (stage.kind === "match") {
      version++;
      return;
    }
    if (stage.kind === "selecting") return reset();
    seats[at] = null;
    offline.delete(id);
    clear(at);
    version++;
  }
  function blocked() {
    if (seats.includes(null)) return "missing" as const;
    if (swaps.length) return "pendingSwap" as const;
    if (offline.size) return "offline" as const;
  }
  function stamp() {
    const roomPhase = () => {
      switch (stage.kind) {
        case "lobby":
          return 0;
        case "match":
          return stage.phase;
        case "selecting":
          return stage.selection.phase();
        default:
          return stage satisfies never;
      }
    };
    return {
      version,
      round,
      phase: roomPhase(),
    };
  }
  async function submit(id: number, input: unknown) {
    const parsed = request.safeParse(input);
    if (!parsed.success || !seats.includes(id) || offline.has(id)) return false;
    const { op, ...token } = parsed.data;
    if (
      token.version !== version ||
      token.round !== round ||
      token.phase !== stamp().phase
    )
      return false;
    if (stage.kind === "match") {
      const { match, owners } = stage;
      if (
        op.kind === "return" &&
        id === 0 &&
        (match.finished() || offline.size)
      ) {
        reset();
        return true;
      }
      return (
        op.kind === "play" &&
        !offline.size &&
        owners[op.seat] === id &&
        match.submit(op.seat, op.input)
      );
    }
    if (stage.kind === "selecting") {
      const { selection } = stage;
      if (
        op.kind !== "pick" ||
        !selection.pick(id, op.seat, op.name, op.deputy)
      )
        return false;
      if (selection.complete())
        stage = {
          kind: "match",
          owners: selection.owners,
          phase: selection.phase(),
          match: await networkMatch(mode, selection.finish(), await random()),
        };
      return true;
    }
    const from = seats.indexOf(id);
    switch (op.kind) {
      case "seating":
        if (id !== 0) return false;
        randomSeats = op.random;
        swaps = [];
        break;
      case "configure": {
        const current = players();
        if (
          id !== 0 ||
          !sizes(op.mode).includes(op.count) ||
          op.count < current.length
        )
          return false;
        mode = op.mode;
        seats = Array.from({ length: op.count }, (_, i) => current[i] ?? null);
        swaps = [];
        break;
      }
      case "move":
        if (randomSeats || op.to >= seats.length || op.to === from)
          return false;
        if (seats[op.to] === null) {
          seats[op.to] = id;
          seats[from] = null;
          clear(from, op.to);
        } else {
          if (swaps.some((s) => s.from === from)) return false;
          swaps = [...swaps, { from, to: op.to }];
        }
        break;
      case "reply": {
        const swap = swaps.find((s) => s.from === op.from && s.to === from);
        if (!swap) return false;
        if (op.accept) {
          const other = seats[op.from];
          if (other == null) return false;
          seats[from] = other;
          seats[op.from] = id;
          clear(from, op.from);
        } else swaps = swaps.filter((s) => s !== swap);
        break;
      }
      case "start":
        if (id !== 0 || blocked()) return false;
        stage = {
          kind: "selecting",
          selection: draft(mode, players(), await random(), {
            lordSeed: mode === "身份模式" ? await random() : undefined,
            shuffleSeed: randomSeats ? await random() : undefined,
          }),
        };
        round++;
        break;
      case "pick":
      case "play":
      case "return":
        return false;
      default:
        op satisfies never;
    }
    version++;
    return true;
  }
  function snapshot(id: number): Snapshot {
    const labels = definition(mode).阵营.座位身份;
    const control = groups(mode, seats.length);
    const game = stage.kind === "match" ? stage.match : undefined;
    const selection = stage.kind === "selecting" ? stage.selection : undefined;
    const owners = stage.kind === "match" ? stage.owners : selection?.owners;
    const frames =
      game && owners
        ? owners.flatMap((owner, i) => (owner === id ? [game.frame(i)] : []))
        : [];
    const acting = game?.acting();
    return {
      ...stamp(),
      id,
      mode,
      randomSeats,
      blocked: blocked(),
      swaps,
      available: available(),
      paused: !!offline.size && !game?.finished(),
      seats: seats.map((player, i) => ({
        player,
        offline: player !== null && offline.has(player),
        roles: requireAt(control, i, "控制分配").map(
          (n) => labels?.[n - 1] ?? "",
        ),
      })),
      draft: selection?.project(id),
      owners,
      frames,
      acting,
    };
  }
  return { join, leave, available, submit, snapshot };
}
const frameSchema = z.custom<Frame>((value) => {
  const f = value as Frame;
  return (
    Number.isSafeInteger(f?.revision) &&
    Number.isSafeInteger(f.game?.seat) &&
    Array.isArray(f.game.offers) &&
    Array.isArray(f.game.fighters) &&
    Array.isArray(f.game.player?.hand) &&
    Array.isArray(f.events) &&
    !!f.costs
  );
});
export const packet = z.strictObject({
  rejected: z.boolean(),
  submission: index.optional(),
  state: z
    .strictObject({
      version: index,
      round: index,
      phase: index,
      id: index,
      mode: z.enum(modes),
      randomSeats: z.boolean(),
      seats: z
        .array(
          z.strictObject({
            player: index.nullable(),
            offline: z.boolean(),
            roles: z.array(z.string()),
          }),
        )
        .min(2)
        .max(8),
      swaps: z.array(z.strictObject({ from: index, to: index })).max(8),
      blocked: z.enum(["missing", "pendingSwap", "offline"]).optional(),
      available: z.boolean(),
      paused: z.boolean(),
      owners: z.array(index).max(8).optional(),
      acting: index.optional(),
      draft: z
        .array(
          z.strictObject({
            owner: index,
            role: z.string().optional(),
            confirmed: z.boolean(),
            character: z.string().optional(),
            active: z.boolean(),
            choices: z.array(z.string()),
          }),
        )
        .max(8)
        .optional(),
      frames: z.array(frameSchema).max(3),
    })
    .refine(
      (s) =>
        s.seats.some((seat) => seat.player === s.id) &&
        s.frames.every((f) => s.owners?.[f.game.seat] === s.id),
    ),
});

export type Snapshot = z.infer<typeof packet>["state"];
