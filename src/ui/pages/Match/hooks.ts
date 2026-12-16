import { useReducer } from "react";
import {
  type DecisionInput,
  decisionIntent,
} from "../../../application/interaction";
import type { Action, Offer, Seat } from "../../../engine/types";
import {
  type Event,
  type Interaction,
  initial,
  interactionView,
  transition,
} from "./interaction";

const empty: DecisionInput = { offers: [] };

export function useInteraction(
  input: DecisionInput = empty,
  auto: boolean,
  submit: (action: Action) => void,
) {
  const intent = decisionIntent(input);
  // A new decision invalidates all local selections, even for the same skill.
  const [snapshot, dispatch] = useReducer(
    (previous: { input: DecisionInput; state: Interaction }, event: Event) => ({
      input,
      state: transition(previous.state, event),
    }),
    input,
    () => ({ input, state: initial(intent) }),
  );
  const reset = () => dispatch({ type: "reset", intent });
  if (snapshot.input !== input) reset();
  const state = snapshot.input === input ? snapshot.state : initial(intent);
  const view = interactionView(input, state, auto);
  const { cardPlay, targetOffers, confirmation } = view;
  function submitAction(action: Action) {
    reset();
    submit(action);
  }
  return {
    ...view,
    state,
    reset,
    submitAction,
    selectSkill(skill?: string) {
      if (!skill || skill === view.selectedSkill) reset();
      else dispatch({ type: "skill", skill });
    },
    choose(offer: Offer) {
      if (offer.selection) dispatch({ type: "select", offer });
      else submitAction(offer.action);
    },
    toggle(id: number) {
      if (view.selectable?.selection.cards.includes(id))
        dispatch({
          type: "toggle",
          id,
          replace: view.replace,
          resetTargets: view.direct,
        });
    },
    selectTarget(target: Seat) {
      dispatch({
        type: "targets",
        targets: (state.kind === "playCard"
          ? cardPlay
          : targetOffers
        ).nextTargets(target),
      });
    },
    selectAp(count: number) {
      dispatch({ type: "ap", count });
    },
    selectChoice(key: string) {
      dispatch({ type: "choice", key });
    },
    confirm() {
      if (confirmation.kind === "ready") submitAction(confirmation.action);
    },
    cardPlay: {
      ...cardPlay,
      selectCard(card: number) {
        if (card === cardPlay.card) reset();
        else dispatch({ type: "play", card });
      },
      cancel: reset,
      confirm() {
        if (cardPlay.selected) submitAction(cardPlay.selected);
      },
    },
  };
}
