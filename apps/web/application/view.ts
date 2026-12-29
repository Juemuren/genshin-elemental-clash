import type { createModeMatch } from "@gec/content/mode-match";
import type { PlayerState } from "@gec/controllers/types";
import {
  type Card,
  decisionFor,
  fighterAt,
  hiddenCard,
  requireAt,
  type State,
} from "@gec/engine/types";

type RunningMatch = Omit<ReturnType<typeof createModeMatch>, "actionsAt"> & {
  isLocal: (state: State, seat: number) => boolean;
};

type Viewer =
  | { kind: "private"; seat: number }
  | { kind: "local"; seat: number };

export type Perspective =
  | { kind: "acting"; viewingSeat: number }
  | {
      kind: "watching";
      viewingSeat: number;
      controlledSeats: readonly number[];
    };

export function selectPerspective(
  controlledSeats: readonly number[],
  actingSeat: number | undefined,
  preferred?: number,
): Perspective {
  if (actingSeat !== undefined && controlledSeats.includes(actingSeat))
    return { kind: "acting", viewingSeat: actingSeat };
  const viewingSeat =
    preferred !== undefined && controlledSeats.includes(preferred)
      ? preferred
      : requireAt(controlledSeats, 0, "可控座位");
  return { kind: "watching", viewingSeat, controlledSeats };
}

export function controlledSeats(match: RunningMatch, state: State) {
  return match.seats.flatMap((_, i) => (match.isLocal(state, i) ? [i] : []));
}

export function playerState(
  mode: string,
  match: RunningMatch,
  state: State,
  viewer?: Viewer,
): PlayerState {
  const acting = state.decision?.seat ?? state.turn;
  const seat =
    viewer?.seat ??
    selectPerspective(
      controlledSeats(match, state),
      state.result ? undefined : acting,
    ).viewingSeat;
  const teams = match.teamsFor(state);
  const fighters = state.fighters.map((fighter, index) => {
    const info = requireAt(match.seats, index, "对局座位");
    const local =
      viewer?.kind !== "private"
        ? match.isLocal(state, index)
        : viewer.seat === index;
    const { hand, ...publicFighter } = fighter;
    const generals = state.generals?.[index];
    const shown = generals?.shown ?? 0;
    const hidden = Boolean(generals && !local && shown === 0);
    const visibleTeam = () => {
      if (generals && shown) {
        const team = requireAt(teams, index, "阵营");
        if (team.startsWith("野心家-")) {
          return "野心家";
        }
        return team;
      }
      return undefined;
    };
    return {
      fighter: {
        ...publicFighter,
        character: generals && !local ? "" : fighter.character,
        instanceId: generals && !local ? undefined : fighter.instanceId,
        element: hidden ? undefined : match.elementAt(state, index),
        piles: Object.fromEntries(
          Object.entries(publicFighter.piles).map(([name, cards]) => [
            name,
            cards.map((card) =>
              card.faceDown && card.placedBy !== seat ? hiddenCard(card) : card,
            ),
          ]),
        ),
      },
      character: !generals || local || shown & 1 ? info.character : undefined,
      deputy: !generals || local || shown & 2 ? info.deputy : undefined,
      hidden,
      generals,
      team: visibleTeam(),
      handCount: hand.length,
      role: local || match.rolePublic(state, index) ? info.role : undefined,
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
    player: {
      ...fighterAt(fighters, seat),
      hand: fighterAt(state.fighters, seat).hand,
    },
    turn: state.turn,
    lastTurn: state.lastTurn,
    revealedSeats: state.revealedSeats,
    round: state.round,
    phase: state.phase,
    deckCount: state.deck.length,
    discardCount: state.discard.length,
  };
}

export function visibleState(
  mode: string,
  match: RunningMatch,
  state: State,
  viewer?: Viewer,
) {
  const visible = playerState(mode, match, state, viewer);
  const decision = decisionFor(state, visible.seat);
  const publicPreview = state.decision?.options.some(
    (option) => option.selection?.distribution?.source === "shown",
  )
    ? state.decision.preview
    : undefined;
  const handler = state.decision?.handler;
  const duel =
    handler?.kind === "duel"
      ? handler.seats.map((seat) => {
          const chosen = handler.chosen;
          if (!chosen || seat !== chosen.seat) return { seat, card: undefined };
          const card =
            seat === visible.seat
              ? visible.player.hand.find((c) => c.id === chosen.id)
              : undefined;
          return { seat, card: card ?? { faceDown: true as const, id: -1 } };
        })
      : undefined;
  return {
    ...visible,
    duel,
    result: state.result,
    decision: decision?.title,
    responseContext: decision?.responseContext,
    rescueTarget:
      decision?.handler.kind === "rescue" ? decision.handler.target : undefined,
    activationSkill: decision?.activationSkill,
    preview: decision?.preview ?? publicPreview ?? [],
  };
}

export function view(
  mode: string,
  match: RunningMatch,
  state: State,
  viewer?: Viewer,
) {
  const visible = visibleState(mode, match, state, viewer);
  const acting = state.decision?.seat ?? state.turn;
  const waitingFor =
    !state.result && !visible.decision && acting !== visible.seat
      ? acting
      : undefined;
  return {
    showSeat: match.interaction?.显示座次 ?? true,
    editablePiles: match.interaction?.允许管理牌堆
      ? { deck: state.deck, discard: state.discard }
      : undefined,
    waitingFor,
    ...visible,
    offers:
      waitingFor === undefined ? match.legalActions(state, visible.seat) : [],
    cost: (card: Card): number | undefined =>
      match.costAt(state, visible.seat, card),
  };
}
