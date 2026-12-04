import { useState } from "react";
import type { Action, Offer } from "../../../../engine";
import type { Seat } from "../../../../engine/types";

export function useCardPlay(
  offers: readonly Offer[],
  submit: (action: Action) => void,
) {
  const [draft, setDraft] = useState<{ card: number; target?: Seat }>();
  const options = offers.flatMap(({ action }) =>
    action.kind === "play" && action.card === draft?.card ? [action] : [],
  );
  const selected = options.find(({ target }) => target === draft?.target);

  function selectCard(card: number) {
    setDraft((previous) => (previous?.card === card ? undefined : { card }));
  }

  function selectTarget(target: Seat) {
    const action = options.find((option) => option.target === target);
    if (action) setDraft({ card: action.card, target });
  }

  function cancel() {
    setDraft(undefined);
  }

  function confirm() {
    if (!selected) return;
    submit(selected);
    cancel();
  }

  return {
    card: options[0]?.card,
    targets: options.map(({ target }) => target),
    target: selected?.target,
    selectCard,
    selectTarget,
    cancel,
    confirm,
  };
}

export function useOfferSelection(
  offers: readonly Offer[],
  submit: (action: Action) => void,
) {
  const [offerKey, setOfferKey] = useState<string>();
  const [picked, setPicked] = useState<number[]>([]);
  const actions = offers.filter((offer) => offer.action.kind !== "surrender");
  const selectable =
    actions.find((offer) => offer.key === offerKey) ??
    (actions.length === 1 && actions[0].selection ? actions[0] : undefined);
  const mandatory = Boolean(selectable && actions.length === 1);

  function clear() {
    setOfferKey(undefined);
    setPicked([]);
  }

  function choose(offer: Offer) {
    if (offer.selection && selectable?.key !== offer.key) {
      setOfferKey(offer.key);
      setPicked([]);
      return;
    }
    const action = offer.action;
    submit(
      offer.selection && "cards" in action
        ? { ...action, cards: picked }
        : action,
    );
    clear();
  }

  function toggle(id: number) {
    if (!selectable?.selection) return;
    setPicked((previous) =>
      previous.includes(id)
        ? previous.filter((value) => value !== id)
        : previous.length < (selectable.selection?.count ?? 0)
          ? [...previous, id]
          : previous,
    );
  }

  const surrender = offers.find((offer) => offer.action.kind === "surrender");

  return {
    actions,
    surrender,
    selectable,
    picked,
    mandatory,
    choose,
    clear,
    toggle,
  };
}
