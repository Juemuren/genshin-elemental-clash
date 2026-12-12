import { create } from "zustand";
import type { 模式开局 } from "../../data/types/modes";
import { createMatch } from "../content/mode-match";
import { playableCards } from "../engine/core";
import type {
  Action,
  Card,
  GameEvent,
  GameMessage,
  State,
} from "../engine/types";

type RunningMatch = ReturnType<typeof createMatch>;

function view(mode: string, match: RunningMatch, state: State) {
  const seat = state.result
    ? match.seats.findIndex(({ local }) => local)
    : (state.decision?.seat ?? state.turn);
  const teams = match.teamsFor(state);
  const fighters = state.fighters.map((fighter, index) => {
    const info = match.seats[index];
    const local = match.isLocal(state, index);
    const { hand, ...publicFighter } = fighter;
    const generals = state.generals?.[index];
    const shown = generals?.shown ?? 0;
    const hidden = Boolean(generals && !local && shown === 0);
    return {
      fighter: {
        ...publicFighter,
        element: match.elementAt(state, index),
        piles: Object.fromEntries(
          Object.entries(publicFighter.piles).map(([name, cards]) => [
            name,
            cards.map((card) =>
              card.faceDown && card.placedBy !== seat
                ? { id: card.id, kind: "", rank: 0, suit: "", faceDown: true }
                : card,
            ),
          ]),
        ),
      },
      local,
      character: !generals || local || shown & 1 ? info.character : undefined,
      deputy: !generals || local || shown & 2 ? info.deputy : undefined,
      hidden,
      generals,
      team:
        generals && shown
          ? teams[index].startsWith("野心家-")
            ? "野心家"
            : teams[index]
          : undefined,
      handCount: hand.length,
      role: match.roleVisible(state, index) ? info.role : undefined,
      hp: fighter.hpLimit ?? info.rule.hp,
      ap: fighter.apLimit ?? info.rule.ap,
      skills: local ? match.skillIdsAt(state, index) : [],
    };
  });
  return {
    mode,
    objective: match.objectiveAt(state, seat),
    seat,
    fighters,
    player: { ...fighters[seat], hand: playableCards(state, seat) },
    turn: state.turn,
    round: state.round,
    phase: state.phase,
    result: state.result,
    deckCount: state.deck.length,
    discardCount: state.discard.length,
    decision: state.decision?.title,
    activationSkill: state.decision?.activationSkill,
    preview: state.decision?.preview ?? [],
    offers: match.legalActions(state, seat),
    cost: (card: Card) => match.costAt(state, seat, card),
  };
}

interface Match {
  game?: ReturnType<typeof view>;
  events: GameEvent[];
  error?: GameMessage;
  busy: boolean;
  start: (mode: string, setup: 模式开局) => void;
  submit: (action: Action) => void;
  leave: () => void;
}

export const useMatch = create<Match>((set, get) => {
  let state: State | undefined;
  let running: RunningMatch | undefined;
  let generation = 0;
  return {
    events: [],
    busy: false,
    async start(mode, setup) {
      if (get().busy) return;
      const revision = ++generation;
      set({ busy: true, error: undefined });
      try {
        const match = createMatch(mode, setup);
        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        const started = await match.startAsync(seed);
        if (revision !== generation) return;
        state = started.state;
        running = match;
        set({
          game: view(mode, match, state),
          events: started.events,
        });
      } catch {
        if (revision === generation) set({ error: { kind: "illegalAction" } });
      } finally {
        if (revision === generation) set({ busy: false });
      }
    },
    async submit(action) {
      const game = get().game;
      const match = running;
      if (!state || !game || !match || get().busy) return;
      const revision = generation;
      set({ busy: true });
      try {
        const result = await match.dispatchAsync(state, action, game.seat);
        if (revision !== generation) return;
        if (!result.ok) {
          set({ error: result.error });
          return;
        }
        state = result.state;
        set((previous) => ({
          game: view(game.mode, match, result.state),
          events: [...previous.events, ...result.events],
          error: undefined,
        }));
      } catch {
        if (revision === generation) set({ error: { kind: "illegalAction" } });
      } finally {
        if (revision === generation) set({ busy: false });
      }
    },
    leave() {
      generation++;
      state = undefined;
      running = undefined;
      set({ game: undefined, events: [], error: undefined, busy: false });
    },
  };
});
