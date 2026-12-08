import { useState } from "react";
import type { Action, Offer } from "../../../../engine";
import type { Seat } from "../../../../engine/types";

export function useCardPlay(
  offers: readonly Offer[],
  submit: (action: Action) => void,
) {
  const [draft, setDraft] = useState<{
    card: number;
    targets: Seat[];
    cost?: number;
  }>();
  const options = offers.flatMap(({ action }) =>
    action.kind === "play" && action.card === draft?.card ? [action] : [],
  );
  const targetsFor = (option: Extract<Action, { kind: "play" }>) =>
    option.targets ?? [option.target];
  const costs = [
    ...new Set(
      options.flatMap(({ cost }) => (cost === undefined ? [] : [cost])),
    ),
  ];
  const cost = draft?.cost ?? costs[0];
  const selected = options.find((option) => {
    const targets = targetsFor(option);
    return (
      option.cost === cost &&
      targets.length === draft?.targets.length &&
      targets.every((target) => draft.targets.includes(target))
    );
  });

  function selectCard(card: number) {
    setDraft((previous) =>
      previous?.card === card ? undefined : { card, targets: [] },
    );
  }

  function selectTarget(target: Seat) {
    if (!draft) return;
    if (draft.targets.includes(target)) {
      setDraft({
        ...draft,
        targets: draft.targets.filter((seat) => seat !== target),
      });
      return;
    }
    const next = [...draft.targets, target];
    const canExtend = options.some((option) =>
      next.every((seat) => targetsFor(option).includes(seat)),
    );
    setDraft({ ...draft, targets: canExtend ? next : [target] });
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
    targets: [...new Set(options.flatMap(targetsFor))],
    selectedTargets: draft?.targets ?? [],
    ready: !!selected,
    costs,
    cost,
    selectCost: (cost: number) =>
      setDraft((previous) => previous && { ...previous, cost }),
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

export function offerTargets(offer: Offer) {
  return (
    offer.targets ??
    (offer.action.kind === "skill" ? offer.action.targets : undefined)
  );
}

export function useOfferTargets(offers: readonly Offer[]) {
  const [selected, setSelected] = useState<Seat[]>([]);
  const sets = offers.flatMap((offer) => {
    const targets = offerTargets(offer);
    return targets === undefined ? [] : [targets];
  });
  return {
    seats: [...new Set(sets.flat())],
    selected,
    clear: () => setSelected([]),
    matches(offer: Offer) {
      const targets = offerTargets(offer);
      return (
        targets === undefined ||
        (targets.length === selected.length &&
          targets.every((seat) => selected.includes(seat)))
      );
    },
    select(seat: Seat) {
      setSelected((current) => {
        if (current.includes(seat))
          return current.filter((target) => target !== seat);
        const next = [...current, seat];
        return sets.some((set) => next.every((target) => set.includes(target)))
          ? next
          : [seat];
      });
    },
  };
}
