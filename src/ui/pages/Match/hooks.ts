import { useState } from "react";
import type { Action, Offer } from "../../../engine";
import type { Seat } from "../../../engine/types";

function defaultTargets(seats: Seat[], autoSelectTarget: boolean): Seat[] {
  return autoSelectTarget && seats.length === 1 ? seats : [];
}

export function useCardPlay(
  offers: readonly Offer[],
  submit: (action: Action) => void,
  autoSelectTarget: boolean,
) {
  const [draft, setDraft] = useState<{
    card: number;
    targets?: Seat[];
  }>();
  const options = offers.flatMap(({ action }) =>
    action.kind === "play" && action.card === draft?.card ? [action] : [],
  );
  const targetsFor = (option: Extract<Action, { kind: "play" }>) =>
    option.targets ?? [option.target];
  const seats = [...new Set(options.flatMap(targetsFor))];
  const selectedTargets =
    draft?.targets ?? defaultTargets(seats, autoSelectTarget);
  const hasTargetCost = options.some(({ cost }) => cost !== undefined);
  const selectableOptions =
    hasTargetCost && draft
      ? options.filter((option) =>
          selectedTargets.every((target) =>
            targetsFor(option).includes(target),
          ),
        )
      : options;
  const selected = options.find((option) => {
    const targets = targetsFor(option);
    return (
      targets.length === selectedTargets.length &&
      targets.every((target) => selectedTargets.includes(target))
    );
  });

  function selectCard(card: number) {
    setDraft((previous) => (previous?.card === card ? undefined : { card }));
  }

  function selectTarget(target: Seat) {
    if (!draft) return;
    if (selectedTargets.includes(target)) {
      setDraft({
        ...draft,
        targets: selectedTargets.filter((seat) => seat !== target),
      });
      return;
    }
    const next = [...selectedTargets, target];
    const canExtend = options.some((option) =>
      next.every((seat) => targetsFor(option).includes(seat)),
    );
    if (canExtend || !hasTargetCost) {
      setDraft({ ...draft, targets: canExtend ? next : [target] });
    }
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
    targets: [...new Set(selectableOptions.flatMap(targetsFor))],
    selectedTargets,
    ready: !!selected,
    cost: selected?.cost,
    selectCard,
    selectTarget,
    cancel,
    confirm,
  };
}

export function useSkillDraft(
  offers: readonly Offer[],
  autoSelectTarget: boolean,
) {
  const [picked, setPicked] = useState<number[]>([]);
  const [selectedAp, selectAp] = useState<number>();
  const compatible = offers.filter(
    (offer) =>
      picked.length <= (offer.selection?.count ?? 0) &&
      picked.every((id) => offer.selection?.cards.includes(id)),
  );
  const targets = useOfferTargets(compatible, autoSelectTarget);
  const candidates = compatible.filter((offer) =>
    targets.selected.every((seat) => offerTargets(offer)?.includes(seat)),
  );
  const cards = [
    ...new Set(
      candidates
        .flatMap(({ selection }) =>
          selection && picked.length < selection.count ? selection.cards : [],
        )
        .concat(picked),
    ),
  ];
  const count = Math.max(0, ...candidates.map((o) => o.selection?.count ?? 0));
  const groups = new Map<
    string,
    { offer: Offer; ready: boolean; ap?: number; as?: string }
  >();
  for (const offer of candidates) {
    const ap =
      offer.label.kind === "skillApOption" ? offer.label.count : undefined;
    const as = offer.action.kind === "skill" ? offer.action.当作 : undefined;
    const quantity = offer.selection?.count ?? 0;
    const key = JSON.stringify([ap, as, quantity]);
    const ready = targets.matches(offer) && picked.length === quantity;
    if (!groups.has(key) || ready) groups.set(key, { offer, ready, ap, as });
  }
  return {
    picked,
    targets,
    apOptions: [
      ...new Set(
        candidates.flatMap(({ label }) =>
          label.kind === "skillApOption" ? [label.count] : [],
        ),
      ),
    ],
    selectedAp,
    selectAp,
    choices: [...groups.values()].filter(
      ({ ap }) => ap === undefined || ap === selectedAp,
    ),
    selectable: count ? { selection: { cards, count } } : undefined,
    toggle(id: number) {
      if (cards.includes(id))
        setPicked(
          picked.includes(id)
            ? picked.filter((value) => value !== id)
            : [...picked, id],
        );
    },
    clear() {
      setPicked([]);
      selectAp(undefined);
      targets.clear();
    },
  };
}

export function useResponseSelection(offers: Offer[], prompt?: string) {
  const [picked, setPicked] = useState<number[]>([]);
  const choosing = prompt === "selectCards";
  const active =
    choosing ||
    [
      "useTrickResponse",
      "dodgePrompt",
      "guardPrompt",
      "rescuePrompt",
      "playResponse",
    ].includes(prompt ?? "") ||
    offers.some((o) => o.responseCard !== undefined);
  const options = active
    ? offers.flatMap((offer) => {
        const selection =
          offer.selection ??
          (offer.responseCard === undefined
            ? undefined
            : { cards: [offer.responseCard], count: 1 });
        return selection ? [{ offer, selection }] : [];
      })
    : [];
  const compatible = options.filter(({ selection }) =>
    picked.every((id) => selection.cards.includes(id)),
  );
  const count = Math.max(0, ...compatible.map((o) => o.selection.count));
  const cards =
    count === 1
      ? options.flatMap((o) => o.selection.cards)
      : [
          ...picked,
          ...compatible.flatMap((o) =>
            picked.length < o.selection.count ? o.selection.cards : [],
          ),
        ];
  return {
    active,
    choosing,
    picked,
    selectable: count ? { selection: { cards, count } } : undefined,
    ready: compatible
      .filter((o) => picked.length === o.selection.count)
      .map((o) => o.offer),
    remaining: active
      ? offers.filter((o) => !o.selection && o.responseCard === undefined)
      : offers,
    clear: () => setPicked([]),
    toggle(id: number) {
      if (!cards.includes(id)) return;
      setPicked(
        picked.includes(id)
          ? picked.filter((value) => value !== id)
          : count === 1
            ? [id]
            : [...picked, id],
      );
    },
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
    const selection = selectable?.selection;
    if (!selection?.cards.includes(id)) return;
    setPicked((previous) =>
      previous.includes(id)
        ? previous.filter((value) => value !== id)
        : selection.count === 1
          ? [id]
          : previous.length < selection.count
            ? [...previous, id]
            : previous,
    );
  }

  const surrender = offers.find((offer) => offer.action.kind === "surrender");

  return {
    actions,
    surrender,
    selectable:
      selectable?.selection &&
      selectable.selection.count > 1 &&
      picked.length >= selectable.selection.count
        ? {
            ...selectable,
            selection: { ...selectable.selection, cards: picked },
          }
        : selectable,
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

export function useOfferTargets(
  offers: readonly Offer[],
  autoSelectTarget: boolean,
) {
  const [picked, setPicked] = useState<Seat[]>();
  const sets = offers.flatMap((offer) => {
    const targets = offerTargets(offer);
    return targets === undefined ? [] : [targets];
  });
  const seats = [...new Set(sets.flat())];
  const selected = picked ?? defaultTargets(seats, autoSelectTarget);
  const multiTarget = sets.some((set) => set.length > 1);
  const extensions = multiTarget
    ? sets.filter((set) => selected.every((seat) => set.includes(seat)))
    : sets;
  return {
    seats: multiTarget ? [...new Set(extensions.flat())] : seats,
    selected,
    clear: () => setPicked(undefined),
    matches(offer: Offer) {
      const targets = offerTargets(offer);
      return (
        targets === undefined ||
        (targets.length === selected.length &&
          targets.every((seat) => selected.includes(seat)))
      );
    },
    select(seat: Seat) {
      setPicked((previous) => {
        const current = previous ?? selected;
        if (current.includes(seat))
          return current.filter((target) => target !== seat);
        const next = [...current, seat];
        return sets.some((set) => next.every((target) => set.includes(target)))
          ? next
          : multiTarget
            ? current
            : [seat];
      });
    },
  };
}
