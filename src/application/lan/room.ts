import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { z } from "zod";
import { Random } from "../../infrastructure/services";
import { runTask, serialTasks } from "../../infrastructure/tasks";
import { useMatch } from "../match";
import { draftDuel, duel, type Frame, present } from "./duel";
import {
  type Failure,
  livePeerServices,
  Network,
  type PeerHandlers,
  type PeerLink,
} from "./peer";

const options = z.array(z.string()).min(1).max(8);
const update = z.object({
  frame: z.custom<Frame>((value) => {
    const f = value as Frame;
    return (
      Number.isSafeInteger(f?.revision) &&
      f.game?.seat === 1 &&
      Array.isArray(f.game.offers) &&
      Array.isArray(f.game.player?.hand) &&
      Array.isArray(f.events) &&
      !!f.costs
    );
  }),
  rejected: z.boolean(),
});
function randomSeed(services: Layer.Layer<Network | Random>) {
  return runTask(
    Effect.provide(
      Effect.gen(function* () {
        const random = yield* Random;
        return random.uint32s(1)[0];
      }),
      services,
    ),
  );
}

type Duel = Awaited<ReturnType<typeof duel>>;
type Room =
  | { kind: "connecting" }
  | { kind: "selecting"; choices: string[] }
  | { kind: "invited"; first: string; choices: string[] }
  | { kind: "joining" }
  | { kind: "hosting"; match: Duel }
  | { kind: "joined" }
  | { kind: "closed" };

export class Signaling extends Context.Service<
  Signaling,
  Pick<PeerLink, "local" | "accept">
>()("clash/Signaling") {}
export class SignalFailure extends Error {
  readonly _tag = "SignalFailure";
  constructor(cause: unknown) {
    super("联机协商失败", { cause });
  }
}
export function negotiate(code?: string) {
  return Effect.gen(function* () {
    const link = yield* Signaling;
    return yield* Effect.tryPromise({
      try: async () => (code === undefined ? link.local() : link.accept(code)),
      catch: (cause) => new SignalFailure(cause),
    });
  });
}

export async function createRoom(
  host: boolean,
  select: (names: string[]) => void,
  failed: (reason: Failure) => void,
  services: Layer.Layer<Network | Random> = livePeerServices,
) {
  const tasks = serialTasks();
  const lifetime = new AbortController();
  const candidates = host ? draftDuel(await randomSeed(services)) : undefined;
  let link: PeerLink | undefined;
  let room: Room = { kind: "connecting" };
  function fail(reason: Failure) {
    if (room.kind === "closed") return;
    room = { kind: "closed" };
    lifetime.abort();
    tasks.close();
    link?.close();
    if (!useMatch.getState().game?.result) {
      useMatch.getState().leave();
      failed(reason);
    }
  }
  function enqueue(task: () => Promise<void>) {
    void tasks.submit(task, () => {
      fail("resolutionError");
      link?.close();
    });
  }
  function display(frame: Frame, rejected = false) {
    const current = useMatch.getState();
    if (room.kind !== "hosting" && room.kind !== "joined") return;
    if (frame.revision < (current.decisionId ?? -1)) return;
    if (current.decisionId === frame.revision && !rejected) return;
    const owner = room;
    useMatch.setState({
      ...present(frame),
      decisionId: frame.revision,
      busy: false,
      error: rejected ? { kind: "illegalAction" } : undefined,
      sendAction(action) {
        if (room !== owner || useMatch.getState().decisionId !== frame.revision)
          return;
        const input = { revision: frame.revision, action };
        useMatch.setState({ busy: true, error: undefined });
        if (room !== owner) return;
        if (owner.kind === "hosting") enqueue(() => apply(owner, 0, input));
        else link?.send(input);
      },
    });
  }
  type Hosting = Extract<Room, { kind: "hosting" }>;
  function publish(owner: Hosting) {
    if (room !== owner) return;
    display(owner.match.frame(0));
    if (room === owner)
      link?.send({ frame: owner.match.frame(1), rejected: false });
  }
  async function apply(owner: Hosting, seat: 0 | 1, input: unknown) {
    if (room !== owner) return;
    const accepted = await owner.match.submit(seat, input);
    if (room !== owner) return;
    if (accepted) publish(owner);
    else if (seat) link?.send({ frame: owner.match.frame(1), rejected: true });
    else display(owner.match.frame(0), true);
  }
  async function receive(input: unknown) {
    const current = room;
    switch (current.kind) {
      case "hosting":
        return apply(current, 1, input);
      case "invited": {
        if (typeof input !== "string" || !current.choices.includes(input))
          return;
        const match = await duel(
          current.first,
          input,
          await randomSeed(services),
        );
        if (room !== current) return;
        room = { kind: "hosting", match };
        publish(room);
        return;
      }
      case "selecting": {
        if (host) return;
        const choices = options.parse(input);
        room = { kind: "selecting", choices };
        select(choices);
        return;
      }
      case "joining":
      case "joined": {
        const { frame, rejected } = update.parse(input);
        if (current.kind === "joining") room = { kind: "joined" };
        display(frame, rejected);
        return;
      }
      case "connecting":
      case "closed":
        return;
    }
  }
  function pick(name: string) {
    if (room.kind !== "selecting" || !room.choices.includes(name)) return;
    room = candidates
      ? { kind: "invited", first: name, choices: candidates(name) }
      : { kind: "joining" };
    select([]);
    link?.send(room.kind === "invited" ? room.choices : name);
  }
  const handlers: PeerHandlers = {
    opened: () => {
      if (room.kind !== "connecting") return;
      const choices = candidates?.() ?? [];
      room = { kind: "selecting", choices };
      select(choices);
    },
    receive: (input) => enqueue(() => receive(input)),
    failed: fail,
  };
  link = await runTask(
    Effect.provide(
      Effect.flatMap(Network, (network) => network.open(host, handlers)),
      services,
    ),
    lifetime.signal,
  );
  const signaling = Layer.succeed(Signaling, link);
  function exchange(code?: string) {
    return runTask(Effect.provide(negotiate(code), signaling), lifetime.signal);
  }
  const connected = link;
  return {
    connect: connected.connect,
    report: connected.report,
    offer: () => exchange(),
    accept: (code: string) => exchange(code),
    pick,
    close() {
      room = { kind: "closed" };
      lifetime.abort();
      tasks.close();
      connected.close();
      useMatch.getState().leave();
    },
  };
}
