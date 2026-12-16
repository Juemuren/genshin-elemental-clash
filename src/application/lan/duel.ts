import { z } from "zod";
import { modeTemplates } from "../../../data/modes";
import { draftLocalMatch } from "../../content/mode-setup";
import { actionSchema, type GameEvent } from "../../engine/types";
import { createExecution } from "../execution";
import { view } from "../view";

const mode = "单挑模式";
export const command = z.strictObject({
  revision: z.int().nonnegative(),
  action: actionSchema,
});
const publicMessages = new Set([
  "started",
  "phase",
  "drew",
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
  "guarded",
  "rescued",
  "attached",
  "reacted",
  "restored",
]);

export function draftDuel(seed: number) {
  const definition = modeTemplates.get(mode);
  if (!definition) throw new Error(mode);
  const draft = draftLocalMatch(definition, 2, 0, seed);
  return (first?: string) =>
    draft.options(first ? 1 : 0, new Set(first ? [first] : []));
}

export async function duel(first: string, second: string, seed: number) {
  const { engine } = createExecution(mode, {
    座位: [
      { character: first, local: true },
      { character: second, local: false },
    ],
  });
  let { state, events } = await engine.start(seed);
  let revision = 0;
  function frame(seat: 0 | 1) {
    const { cost, editablePiles: _, ...game } = view(mode, engine, state, seat);
    if (seat === 1 && game.result && game.result !== "draw")
      game.result = game.result === "victory" ? "defeat" : "victory";
    const costs = Object.fromEntries(
      game.player.hand.map((card) => [card.id, cost(card)]),
    );
    return {
      revision,
      game,
      costs,
      events: events
        .filter((e) => publicMessages.has(e.message.kind))
        .map(({ cards: _, ...event }) => event),
    };
  }
  async function submit(seat: 0 | 1, input: unknown) {
    const parsed = command.safeParse(input);
    if (
      !parsed.success ||
      parsed.data.revision !== revision ||
      state.result ||
      (state.decision?.seat ?? state.turn) !== seat
    )
      return false;
    const next = await engine.dispatch(state, parsed.data.action, seat);
    if (!next.ok || parsed.data.revision !== revision) return false;
    revision++;
    state = next.state;
    events = [...events, ...next.events].slice(-60);
    return true;
  }
  return { frame, submit };
}
export type Frame = ReturnType<Awaited<ReturnType<typeof duel>>["frame"]>;
export function present({ game, costs, events }: Frame): {
  game: ReturnType<typeof view>;
  events: GameEvent[];
} {
  return {
    game: { ...game, editablePiles: undefined, cost: (card) => costs[card.id] },
    events,
  };
}
