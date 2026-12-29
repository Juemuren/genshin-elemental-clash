import type { createModeMatch } from "@gec/content/mode-match";
import { projectSeat } from "@gec/content/mode-view";
import type { PlayerState } from "@gec/controllers/types";
import {
  type Card,
  decisionFor,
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
  return projectSeat(
    mode,
    match,
    state,
    seat,
    viewer?.kind === "private"
      ? undefined
      : (index) => match.isLocal(state, index),
  );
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
