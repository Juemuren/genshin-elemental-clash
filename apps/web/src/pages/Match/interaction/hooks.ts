import type { Action, Offer, Seat } from "@gec/engine/types";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { type EndRequest, endPlay } from "./endPlay";
import { type DecisionInput, decisionIntent } from "./intent";
import {
  type Event,
  initial,
  interactionView,
  offerTargets,
  transition,
} from "./model";

const empty: DecisionInput = { offers: [] };

export function useInteraction(
  input: DecisionInput = empty,
  auto: boolean,
  submit: (action: Action) => void,
  revision?: string,
) {
  const intent = decisionIntent(input);
  const identity = revision ?? input;
  const [draft, setDraft] = useState<{
    identity: typeof identity;
    events: Event[];
  }>({ identity, events: [] });
  const events = draft.identity === identity ? draft.events : [];
  if (draft.identity !== identity) setDraft({ identity, events: [] });
  const { state, history } = useMemo(
    () => restoreDraft(input, events, auto),
    [input, events, auto],
  );
  if (
    draft.identity === identity &&
    (history.length !== events.length ||
      history.some((e, i) => {
        const prior = events[i];
        return (
          e.type === "targets" &&
          prior?.type === "targets" &&
          e.targets.length !== prior.targets.length
        );
      }))
  )
    setDraft({ identity, events: history });
  function dispatch(event: Event) {
    switch (event.type) {
      case "reset":
        return setDraft({ identity, events: [] });
      case "play":
      case "skill":
        return setDraft({ identity, events: [event] });
      case "ap":
      case "choice":
      case "select":
      case "targets":
      case "toggle":
        return setDraft({ identity, events: [...history, event] });
      default:
        event satisfies never;
    }
  }
  const reset = () => dispatch({ type: "reset", intent });
  const view = interactionView(input, state, auto);
  const { cardPlay, targetOffers, confirmation } = view;
  const [request, changeRequest] = useState<EndRequest>({ kind: "idle" });
  const current = useRef<EndRequest | undefined>(undefined);
  const { finish, free, ending } = endPlay(
    view.actions,
    state.kind,
    identity,
    request,
  );
  const truce = view.actions.find(
    ({ action }) => action.kind === "mode" && action.option === "offerTruce",
  );
  const buttons = view.actions.filter(
    (o) =>
      o.action.kind !== "play" &&
      o !== truce &&
      (o !== finish || free) &&
      targetOffers.matches(o),
  );
  const options = buttons.filter((o) => o !== finish);
  if (request.kind === "end" && !ending) changeRequest({ kind: "idle" });
  useLayoutEffect(() => {
    current.current = ending ? request : undefined;
    return () => {
      current.current = undefined;
    };
  }, [request, ending]);
  function requestEnd() {
    if (free && finish && !ending)
      changeRequest({ kind: "end", identity, key: finish.key });
  }
  function cancelEnd() {
    current.current = undefined;
    changeRequest({ kind: "idle" });
  }

  return {
    ...view,
    buttons,
    options,
    truce,
    finish,
    free,
    ending,
    requestEnd,
    cancelEnd,
    confirmEnd() {
      if (!ending || !finish || current.current !== request) return;
      cancelEnd();
      submit(finish.action);
    },
    undo() {
      if (!history.length) return false;
      setDraft({ identity, events: history.slice(0, -1) });
      return true;
    },
    confirmTarget(target: Seat) {
      const event: Event = { type: "targets", targets: [target] };
      const next = interactionView(input, transition(state, event), auto);
      if (next.cardPlay.selected) return submit(next.cardPlay.selected);
      if (next.confirmation.kind === "ready")
        return submit(next.confirmation.action);
      const options = next.actions.filter(
        (o) =>
          offerTargets(o)?.includes(target) && next.targetOffers.matches(o),
      );
      const only = options.length === 1 ? options[0] : undefined;
      if (only && !only.selection) return submit(only.action);
      dispatch(event);
      if (only?.selection)
        setDraft({
          identity,
          events: [...history, event, { type: "select", offer: only }],
        });
    },
    state,
    reset,
    submitAction: submit,
    selectSkill(skill?: string) {
      if (!skill || skill === view.selectedSkill) reset();
      else dispatch({ type: "skill", skill });
    },
    choose(offer: Offer) {
      if (offer === finish) return requestEnd();
      if (offer.selection) dispatch({ type: "select", offer });
      else submit(offer.action);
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
      if (confirmation.kind === "ready") submit(confirmation.action);
    },
    cardPlay: {
      ...cardPlay,
      selectCard(card: number) {
        if (card === cardPlay.card) reset();
        else dispatch({ type: "play", card });
      },
      cancel: reset,
      confirm() {
        if (cardPlay.selected) submit(cardPlay.selected);
      },
    },
  };
}

export function restoreDraft(
  input: DecisionInput,
  events: Event[],
  auto: boolean,
) {
  let state = initial(decisionIntent(input));
  const history: Event[] = [];
  for (let event of events) {
    const view = interactionView(input, state, auto);
    switch (event.type) {
      case "select": {
        const key = event.offer.key;
        const offer = view.actions.find((o) => o.key === key && o.selection);
        if (!offer) return { state, history };
        event = { type: "select", offer };
        break;
      }
      case "skill":
        if (!view.available.includes(event.skill)) return { state, history };
        break;
      case "play": {
        const id = event.card;
        if (
          !view.actions.some(
            (o) => o.action.kind === "play" && o.action.card === id,
          )
        )
          return { state, history };
        break;
      }
      case "ap":
        if (!view.apOptions.includes(event.count)) return { state, history };
        break;
      case "choice": {
        const key = event.key;
        if (!view.choices.some((o) => o.key === key)) continue;
        break;
      }
      case "toggle":
        if (!view.selectable?.selection.cards.includes(event.id)) continue;
        break;
      case "targets": {
        const seats =
          state.kind === "playCard"
            ? view.cardPlay.targets
            : view.targetOffers.seats;
        event = {
          type: "targets",
          targets: event.targets.filter((t) => seats.includes(t)),
        };
        break;
      }
      case "reset":
        break;
      default:
        event satisfies never;
    }
    state = transition(state, event);
    history.push(event);
  }
  return { state, history };
}
