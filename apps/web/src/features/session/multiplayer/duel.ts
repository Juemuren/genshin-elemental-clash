import { draftLocalMatch } from "@gec/content/mode-setup";
import { modeTemplates } from "@gec/data/modes";
import type { 模式开局 } from "@gec/dsl/types/modes";
import { actionSchema, decisionFor, type GameEvent } from "@gec/engine/types";
import { z } from "zod";
import { createExecution } from "../../../game/execution/execution";
import { view } from "../../../game/execution/view";

const mode = "单挑模式";
export const command = z.strictObject({
  revision: z.int().nonnegative(),
  action: actionSchema,
});
const publicMessages = new Set([
  "started",
  "duel",
  "revealed",
  "phase",
  "drew",
  "skillDraw",
  "discarded",
  "played",
  "skillActivated",
  "placedAbove",
  "placedAboveHidden",
  "healed",
  "damaged",
  "died",
  "surrendered",
  "dodged",
  "convertedUse",
  "convertedResponse",
  "rescued",
  "attached",
  "reacted",
  "restored",
]);

export function publicLog() {
  let sequence = 0;
  const visible = new Map<number, GameEvent>();
  return (events: readonly GameEvent[]) => {
    for (const { id, activationId, cards: _cards, ...event } of events) {
      if (!publicMessages.has(event.message.kind)) continue;
      const parent =
        activationId === undefined ? undefined : visible.get(activationId);
      visible.set(id, {
        ...event,
        id: ++sequence,
        ...(parent && { activationId: parent.id }),
      });
      if (visible.size > 60) {
        const oldest = visible.keys().next();
        if (!oldest.done) visible.delete(oldest.value);
      }
    }
    const first = sequence - visible.size + 1;
    return Array.from(
      visible.values(),
      ({ activationId, ...event }): GameEvent =>
        activationId !== undefined && activationId >= first
          ? { ...event, activationId }
          : event,
    );
  };
}

export function draftDuel(seed: number) {
  const definition = modeTemplates.get(mode);
  if (!definition) throw new Error(mode);
  const draft = draftLocalMatch(definition, 2, 0, seed);
  return (seat: 0 | 1) => draft.options(seat, new Set());
}

export async function duel(first: string, second: string, seed: number) {
  return networkMatch(
    mode,
    {
      座位: [
        { character: first, local: true },
        { character: second, local: false },
      ],
    },
    seed,
  );
}
export async function networkMatch(
  mode: string,
  setup: 模式开局,
  seed: number,
) {
  const { engine } = createExecution(mode, setup, {
    continueAfterElimination: true,
  });
  const project = publicLog();
  const start = await engine.start(seed);
  let state = start.state;
  let events = project(start.events);
  let revision = 0;
  function frame(seat: number) {
    const {
      cost,
      editablePiles: _,
      ...game
    } = view(mode, engine, state, { kind: "private", seat: seat });
    if (state.winningTeam)
      game.result =
        engine.teamsFor(state)[seat] === state.winningTeam
          ? "victory"
          : "defeat";
    const costs = Object.fromEntries(
      game.player.hand.map((card) => [card.id, cost(card)]),
    );
    return {
      revision,
      game,
      costs,
      events,
    };
  }
  async function apply(seat: number, input: unknown) {
    const parsed = command.safeParse(input);
    if (
      !parsed.success ||
      parsed.data.revision !== revision ||
      state.result ||
      (state.decision ? !decisionFor(state, seat) : state.turn !== seat)
    )
      return false;
    const next = await engine.dispatch(state, parsed.data.action, seat);
    if (!next.ok || parsed.data.revision !== revision) return false;
    // 两份回答共享一个版本，先到的回答不能使另一方已发送的指令失效。
    if (
      next.state.decision?.handler.kind !== "duel" ||
      !next.state.decision.handler.chosen
    )
      revision++;
    state = next.state;
    events = project(next.events);
    return true;
  }
  let queue = Promise.resolve();
  function submit(seat: number, input: unknown) {
    const result = queue.then(() => apply(seat, input));
    queue = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  return {
    frame,
    submit,
    acting: () => state.decision?.seat ?? state.turn,
    finished: () => !!state.result,
  };
}
export type Frame = ReturnType<
  Awaited<ReturnType<typeof networkMatch>>["frame"]
>;
export function present({ game, costs, events }: Frame): {
  game: ReturnType<typeof view>;
  events: GameEvent[];
} {
  return {
    game: {
      ...game,
      editablePiles: undefined,
      cost: (card) => {
        const cost = costs[card.id];
        if (
          cost === undefined &&
          game.player.hand.some(({ id }) => id === card.id)
        )
          throw new Error(`联机手牌缺少费用：${card.kind}`);
        return cost;
      },
    },
    events,
  };
}
