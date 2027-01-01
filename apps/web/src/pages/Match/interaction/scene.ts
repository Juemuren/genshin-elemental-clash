import { cards } from "@gec/content/cards";
import { isKnownCard, type PreviewCard } from "@gec/engine/types";
import type { Game } from "../../../game/perspective";
import type { useInteraction } from "./hooks";

type Interaction = ReturnType<typeof useInteraction>;

export function actionScene(
  game: Game,
  view: Interaction,
  hand: PreviewCard[],
  distributing: boolean,
) {
  if (view.ending)
    return {
      kind: "end" as const,
      confirm: view.confirmEnd,
      cancel: view.cancelEnd,
    };
  if (game.result || distributing) return { kind: "hidden" as const };
  if (game.waitingFor !== undefined)
    return {
      kind: "waiting" as const,
      seat: game.seat,
      waitingFor: game.waitingFor,
    };
  const { cardPlay } = view;
  if (cardPlay.card !== undefined) {
    const face = hand
      .filter(isKnownCard)
      .find((card) => card.id === cardPlay.card);
    return {
      kind: "target" as const,
      face,
      cost:
        face && cards[face.kind]?.template.类型 !== "装备牌"
          ? cardPlay.cost
          : undefined,
      count: cardPlay.multiTarget ? cardPlay.selectedTargets.length : undefined,
      confirm: cardPlay.ready ? cardPlay.confirm : undefined,
      cancel: cardPlay.cancel,
    };
  }
  const {
    state,
    available,
    selectedSkill,
    apOptions,
    selectedAp,
    direct,
    fixed,
    picked,
    choices,
    conversion,
    targetOffers,
    confirmation,
    counts,
    selectable,
  } = view;
  const choosing = state.kind === "chooseCards";
  const response = direct && !choosing ? picked[0] : undefined;
  const responseCard =
    response === undefined
      ? undefined
      : hand.filter(isKnownCard).find((card) => card.id === response);
  const activation =
    game.activationSkill && !selectedSkill ? available : undefined;
  const cancel =
    selectedSkill ||
    (fixed &&
      state.kind === "selection" &&
      view.actions.some((o) => o.selection));
  return {
    kind: "decision" as const,
    responseContext: game.responseContext,
    labels: {
      phase: game.phase,
      decision: game.decision,
      rescueTarget: game.rescueTarget,
      fighters: game.fighters,
      ap: game.player.fighter.ap,
      responseCard,
      conversion,
      selectedSkill,
      choosing,
      fixed,
      chooseSkill: !!activation && available.length > 1,
      confirmSkill: !direct && !apOptions.length,
    },
    aura:
      response !== undefined &&
      state.kind === "response" &&
      state.reason.kind === "auraResponse"
        ? state.reason
        : undefined,
    conversion:
      selectedSkill && !direct && !choices.length ? conversion : undefined,
    prompt:
      selectedSkill && view.prompt?.kind !== "skill" ? view.prompt : undefined,
    pickSeat:
      targetOffers.seats.length > 1 ||
      (targetOffers.seats.length === 1 && !targetOffers.selected.length),
    targetCount: targetOffers.multiTarget
      ? targetOffers.selected.length
      : undefined,
    selectionCount: selectable?.selection.count,
    counts,
    adjust:
      !!selectable &&
      picked.length > 0 &&
      !counts.includes(picked.length) &&
      confirmation.kind === "pending",
    activation,
    selectedSkill,
    apOptions,
    selectedAp,
    choices,
    selectedOffer:
      confirmation.kind === "ready" ? confirmation.offer : undefined,
    showConfirm: !!(direct || selectedSkill || fixed),
    confirm: confirmation.kind === "ready" ? view.confirm : undefined,
    cancel: cancel ? view.reset : undefined,
    buttons: view.buttons,
    finish: view.finish,
  };
}

export function handCard(
  view: Interaction,
  id: number,
  hasPreview: boolean,
  ordered: boolean,
) {
  const { selectable, picked, cardPlay } = view;
  return {
    enabled:
      !hasPreview &&
      (selectable
        ? selectable.selection.cards.includes(id)
        : view.actions.some(
            (o) => o.action.kind === "play" && o.action.card === id,
          )),
    index: !hasPreview && ordered ? picked.indexOf(id) : -1,
    selected: (!hasPreview && picked.includes(id)) || cardPlay.card === id,
  };
}
