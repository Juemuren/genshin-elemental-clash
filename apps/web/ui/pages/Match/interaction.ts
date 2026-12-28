import type { Action, Card, Offer, Seat } from "@gec/engine/types";
import type { DecisionInput, Intent } from "../../../application/interaction";

type Draft = { picked: number[]; targets?: Seat[]; choice?: string };
export type Interaction =
  | Extract<Intent, { kind: "waiting" | "distribution" }>
  | (Exclude<Intent, { kind: "waiting" | "distribution" }> & Draft)
  | ({ kind: "skill"; skill: string; ap?: number } & Draft)
  | { kind: "playCard"; card: number; targets?: Seat[] };

export type Event =
  | { type: "reset"; intent: Intent }
  | { type: "skill"; skill: string }
  | { type: "play"; card: number }
  | { type: "select"; offer: Offer }
  | { type: "ap"; count: number }
  | { type: "choice"; key: string }
  | { type: "targets"; targets: Seat[] }
  | { type: "toggle"; id: number; replace: boolean; resetTargets: boolean };

export function initial(intent: Intent): Interaction {
  return intent.kind === "waiting" || intent.kind === "distribution"
    ? intent
    : { ...intent, picked: [] };
}

export function transition(state: Interaction, event: Event): Interaction {
  if (event.type === "reset") return initial(event.intent);
  if (state.kind === "waiting" || state.kind === "distribution") return state;
  switch (event.type) {
    case "skill":
      return { kind: "skill", skill: event.skill, picked: [] };
    case "play":
      return { kind: "playCard", card: event.card };
    case "select":
      return {
        kind: "selection",
        offer: event.offer,
        picked: [],
        targets: state.targets,
      };
    case "ap":
      return state.kind === "skill"
        ? { kind: "skill", skill: state.skill, ap: event.count, picked: [] }
        : state;
    case "targets":
      return state.kind === "playCard"
        ? { ...state, targets: event.targets }
        : { ...state, targets: event.targets, choice: undefined };
    case "choice":
      return state.kind === "playCard"
        ? state
        : { ...state, choice: event.key };
    case "toggle": {
      if (state.kind === "playCard") return state;
      let picked: typeof state.picked;
      if (state.picked.includes(event.id)) {
        picked = state.picked.filter((id) => id !== event.id);
      } else if (event.replace) {
        picked = [event.id];
      } else {
        picked = [...state.picked, event.id];
      }
      return {
        ...state,
        picked,
        choice: undefined,
        targets: event.resetTargets ? undefined : state.targets,
      };
    }
    default:
      return event satisfies never;
  }
}

function defaultTargets(seats: Seat[], autoSelectTarget: boolean): Seat[] {
  return autoSelectTarget && seats.length === 1 ? seats : [];
}

function cardOptions(
  offers: readonly Offer[],
  draft: { card: number; targets?: Seat[] } | undefined,
  autoSelectTarget: boolean,
) {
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
  const matching = options.filter((option) => {
    const targets = targetsFor(option);
    return (
      targets.length === selectedTargets.length &&
      targets.every((target) => selectedTargets.includes(target))
    );
  });

  const selected = matching.length === 1 ? matching[0] : undefined;
  function nextTargets(target: Seat) {
    if (selectedTargets.includes(target))
      return selectedTargets.filter((s) => s !== target);
    const next = [...selectedTargets, target];
    if (options.some((o) => next.every((s) => targetsFor(o).includes(s))))
      return next;
    return hasTargetCost ? selectedTargets : [target];
  }

  return {
    multiTarget: options.some((o) => targetsFor(o).length > 1),
    card: options[0]?.card,
    targets: [...new Set(selectableOptions.flatMap(targetsFor))],
    selectedTargets,
    ready: !!selected,
    cost: selected?.cost,
    nextTargets,
    selected,
  };
}

export function offerTargets(offer: Offer) {
  return (
    offer.targets ??
    (offer.action.kind === "skill" ? offer.action.targets : undefined)
  );
}

function targetOptions(
  offers: readonly Offer[],
  autoSelectTarget: boolean,
  picked?: Seat[],
) {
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
    multiTarget,
    seats: multiTarget ? [...new Set(extensions.flat())] : seats,
    selected,

    matches(offer: Offer) {
      const targets = offerTargets(offer);
      return (
        targets === undefined ||
        (targets.length === selected.length &&
          targets.every((seat) => selected.includes(seat)))
      );
    },
    nextTargets(seat: Seat) {
      if (selected.includes(seat)) return selected.filter((s) => s !== seat);
      const next = [...selected, seat];
      if (sets.some((set) => next.every((s) => set.includes(s)))) {
        return next;
      }
      if (multiTarget) {
        return selected;
      }
      return [seat];
    },
  };
}

export type Confirmation =
  | { kind: "pending" }
  | { kind: "ambiguous"; options: Offer[] }
  | { kind: "ready"; action: Action; offer: Offer };

function confirm(
  matches: Offer[],
  picked: number[],
  choice?: string,
): Confirmation {
  if (!matches.length) return { kind: "pending" };
  const offer =
    matches.length === 1 ? matches[0] : matches.find((o) => o.key === choice);
  if (!offer) return { kind: "ambiguous", options: matches };
  const action = offer.action;
  return {
    kind: "ready",
    offer,
    action:
      offer.selection && "cards" in action
        ? { ...action, cards: picked }
        : action,
  };
}

function apOf(o: Offer) {
  return o.action.kind === "skill" ? o.action.count : o.apChoice;
}
function selectionOf(o: Offer) {
  return (
    o.selection ??
    (o.responseCard === undefined
      ? undefined
      : { cards: [o.responseCard], count: 1 })
  );
}

export function interactionView(
  input: DecisionInput,
  state: Interaction,
  auto: boolean,
) {
  const { offers, activationSkill: activation } = input;
  const selectedSkill = state.kind === "skill" ? state.skill : undefined;
  const available = [
    ...new Set(
      offers.flatMap(({ action, activationSkill }) => {
        if (action.kind === "skill") {
          return [action.skill];
        }
        if (
          action.kind === "answer" &&
          action.option !== "pass" &&
          activationSkill
        ) {
          return [activationSkill];
        }
        return [];
      }),
    ),
  ];
  const visible = offers.filter(({ action, activationSkill }) => {
    if (action.kind === "surrender") return true;
    if (action.kind === "skill") return action.skill === selectedSkill;
    if ((activation || activationSkill) && action.kind === "answer")
      return selectedSkill
        ? activationSkill === selectedSkill && action.option !== "pass"
        : action.option === "pass";
    return !selectedSkill;
  });
  const prompt = visible.find((o) => o.prompt)?.prompt ?? input.decision;
  const picked = "picked" in state ? state.picked : [];
  const selectedAp = state.kind === "skill" ? state.ap : undefined;
  const fixed =
    state.kind === "discard" || state.kind === "selection"
      ? state.offer
      : undefined;
  const direct =
    state.kind === "response" ||
    state.kind === "chooseCards" ||
    (!!selectedSkill &&
      visible.some(
        (o) =>
          o.responseCard !== undefined ||
          (o.action.kind === "answer" &&
            o.label.kind === "playCard" &&
            o.selection?.count === 1),
      ));
  const variants: Offer[] = [];
  const actions: Offer[] = [];
  for (const offer of visible) {
    if (offer.action.kind === "surrender") continue;
    if (fixed) {
      (offer === fixed ? variants : actions).push(offer);
      continue;
    }
    const candidate = direct ? !!selectionOf(offer) : !!selectedSkill;
    if (candidate) variants.push(offer);
    else actions.push(offer);
  }
  const apOptions = [...new Set(variants.flatMap((o) => apOf(o) ?? []))];
  const options = variants.filter(
    (o) => apOf(o) === undefined || apOf(o) === selectedAp,
  );
  const compatible = options.filter((o) => {
    const s = selectionOf(o);
    return (
      picked.length <= (s?.count ?? 0) &&
      picked.every((id) => s?.cards.includes(id))
    );
  });
  const complete = compatible.filter(
    (o) => picked.length === (selectionOf(o)?.count ?? 0),
  );
  const targetCandidates = () => {
    if (direct) {
      return complete;
    }
    if (fixed) {
      return variants;
    }
    if (selectedSkill) {
      return compatible;
    }
    return actions;
  };
  const targetOffers = targetOptions(
    targetCandidates(),
    auto,
    "targets" in state ? state.targets : undefined,
  );
  const candidates = compatible.filter(
    (o) =>
      direct ||
      targetOffers.selected.every((t) => offerTargets(o)?.includes(t)),
  );
  const counts = [
    ...new Set(options.map((o) => selectionOf(o)?.count ?? 0)),
  ].sort((a, b) => a - b);
  const count = Math.max(
    0,
    ...candidates.map((o) => selectionOf(o)?.count ?? 0),
  );
  const replace = count === 1 && !selectedSkill;
  const cards = [
    ...new Set([
      ...picked,
      ...(replace ? options : candidates).flatMap((o) => {
        const s = selectionOf(o);
        return s && (replace || picked.length < s.count) ? s.cards : [];
      }),
    ]),
  ];
  const selectable = count ? { selection: { cards, count } } : undefined;
  // Different material pools can produce the same submitted skill action.
  const matches = [
    ...new Map(
      complete
        .filter(targetOffers.matches)
        .map((o) => [
          o.action.kind === "skill" ? JSON.stringify(o.action) : o.key,
          o,
        ]),
    ).values(),
  ];
  const confirmation = confirm(
    matches,
    picked,
    "choice" in state ? state.choice : undefined,
  );
  const ready = confirmation.kind === "ready" ? confirmation.offer : undefined;
  let conversion: Card["kind"] | undefined;
  if (ready?.action.kind === "skill") {
    conversion = ready.action.当作;
  } else if (ready?.label.kind === "card" || ready?.label.kind === "playCard") {
    conversion = ready.label.face.kind;
  } else {
    conversion = undefined;
  }
  const cardPlay = cardOptions(
    actions,
    state.kind === "playCard" ? state : undefined,
    auto,
  );
  return {
    visible,
    available,
    selectedSkill,
    prompt,
    picked,
    selectedAp,
    apOptions,
    actions,
    selectable,
    counts,
    replace,
    targetOffers,
    cardPlay,
    direct,
    fixed,
    confirmation,
    conversion,
    choices: matches.length > 1 ? matches : [],
    surrender: visible.find((o) => o.action.kind === "surrender"),
  };
}
