import type { Action, Seat } from "@gec/engine/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { usePlayerStatus, useTableControls } from "../../features/session";
import { entity, formatMessage } from "../../game/messages";
import type { Game } from "../../game/perspective";
import { text } from "../../shared/i18n/translator";
import { useInteraction } from "./interaction/hooks";
import { actionScene, handCard } from "./interaction/scene";
import { useNavigation } from "./navigation";
import { type Detail, useDetails } from "./useDetails";
import { zoneLabel } from "./zoneLabel";
export interface MatchProps {
  game: Game;
  help: boolean;
  closeHelp: () => void;
  autoSelectTarget: boolean;
}
export function usePlayerView({ game, help, autoSelectTarget }: MatchProps) {
  const { t } = useTranslation();

  const { decisionId, events, error } = usePlayerStatus();
  // 手动换座不会推进对局指令，但选择草稿和导航都属于当前座位。
  const revision =
    decisionId === undefined ? undefined : `${game.seat}:${decisionId}`;
  const controls = useTableControls();
  const locked = controls.kind === "replay" || controls.locked;

  const [dialog, setDialog] = useState<
    | { kind: "character"; viewer: Seat; seat: Seat; name: string }
    | { kind: "training"; viewer: Seat }
  >();
  if (dialog && dialog.viewer !== game.seat) setDialog(undefined);
  const pile = dialog?.kind === "character" ? dialog : undefined;
  function openPile(seat: Seat, name: string) {
    setDialog({ kind: "character", viewer: game.seat, seat, name });
  }
  function managePiles() {
    if (game.editablePiles) setDialog({ kind: "training", viewer: game.seat });
  }
  const [pendingSurrender, setPendingSurrender] = useState<typeof game>();
  const leaving = !!game && pendingSurrender === game;
  const details = useDetails();
  const [previewDetail, setPreviewDetail] = useState<Detail>();
  const detail = details.detail ?? previewDetail;
  const optionProps = { inspect: details.bind, onPreview: setPreviewDetail };
  const interaction = useInteraction(
    game,
    autoSelectTarget,
    (action: Action) => {
      setPendingSurrender(undefined);
      details.clear();
      if (controls.kind === "live") void controls.submit?.(action);
    },
    revision,
  );
  const {
    state,
    selectedSkill,
    visible,
    selectable,
    picked,
    cardPlay,
    targetOffers,
  } = interaction;
  const activation = game?.activationSkill;
  const continuingSkill =
    !activation && game?.decision && "skill" in game.decision
      ? game.decision.skill
      : undefined;
  const preview =
    visible.find((offer) => offer.preview)?.preview ??
    (activation && !selectedSkill ? [] : (game?.preview ?? []));
  const hasPreview = preview.length > 0;
  const distributing = hasPreview && state.kind === "distribution";
  const zones = visible.find((offer) => offer.previewZones)?.previewZones;
  let rows: { area: `row:${string}`; label: string; cards: typeof preview }[];
  if (hasPreview && !distributing) {
    if (zones?.length) {
      rows = zones.map(({ zone, owner, name, cards }) => ({
        area: `row:${owner}:${zone}:${name ?? ""}`,
        label: zoneLabel(t, game.seat, zone, owner, name),
        cards: preview.filter((card) => cards.includes(card.id)),
      }));
    } else {
      rows = [
        {
          area: "row:preview",
          label: text(t, "match.selection.preview.action"),
          cards: preview,
        },
      ];
    }
  } else {
    rows = [];
  }
  const orderedSelection =
    game.decision?.kind === "deckOrderPrompt" ||
    game.decision?.kind === "orderCards";
  const hand = hasPreview
    ? game.player.hand
    : [
        ...game.player.hand,
        ...Object.values(game.player.fighter.piles)
          .flat()
          .filter((card) => selectable?.selection?.cards.includes(card.id)),
      ];
  const { surrender, truce } = interaction;
  const requestLeave = (value: boolean) =>
    setPendingSurrender(value ? game : undefined);
  const nav = useNavigation(
    game,
    interaction,
    details,
    hand,
    rows,
    locked || help || !!dialog,
    revision ?? game,
    managePiles,
    leaving,
    requestLeave,
  );
  const { choose, skill: selectSkill, target: selectTarget } = nav;
  const choosingTarget = cardPlay.card !== undefined;
  const targetSeats = choosingTarget ? cardPlay.targets : targetOffers.seats;
  const targeting = choosingTarget || targetSeats.length > 0;
  function targetControl(seat: Seat) {
    if (!targetSeats.includes(seat)) return undefined;
    return {
      order: nav.multi
        ? nav.selected.indexOf(seat) + 1 || undefined
        : undefined,
      selected: (choosingTarget
        ? cardPlay.selectedTargets
        : targetOffers.selected
      ).includes(seat),
      select: () => selectTarget(seat),
    };
  }
  const pileCards = pile && game.fighters[pile.seat]?.fighter.piles[pile.name];
  return {
    game,
    help,
    t,
    observation: controls.kind === "observe" ? controls : undefined,
    locked,
    pile,
    openPile,
    pilesOpen: dialog?.kind === "training",
    managePiles,
    closePile: () => setDialog(undefined),
    details,
    detail,
    distributing,
    nav: { at: nav.at, ending: nav.ending },
    targeting,
    targetSeats,
    targetControl,
    pileCards,
    distribution:
      distributing && continuingSkill
        ? {
            identity: revision ?? preview.map((card) => card.id).join("-"),
            props: {
              inert: help || locked,
              seat: game.seat,
              cards: preview,
              offers: interaction.actions,
              title: entity(t, "skills", continuingSkill, "name"),
              inspect: details.bind,
              clear: details.clear,
              submit: interaction.submitAction,
              error: error && formatMessage(t, error),
            },
          }
        : undefined,
    bar: {
      scene: actionScene(game, interaction, hand, distributing),
      perspectives:
        controls.kind === "live" ? controls.perspectives : undefined,
      lastEvent: events.at(-1),
      help,
      t,
      error,
      rows,
      orderedSelection,
      hasPreview,
      picked,
      selectableCards: selectable?.selection.cards,
      optionProps,
      clear: details.clear,
      at: nav.at,
      selectAp: nav.selectAp,
      selectChoice: nav.selectChoice,
      cursor: nav.cursor,
      selectCard: nav.selectCard,
      choose,
      selectSkill,
    },
    footer: {
      player: game.player,
      seat: game.seat,
      cost: game.cost,
      showSeat: game.showSeat,
      phase: game.turn === game.seat && !game.result ? game.phase : undefined,
      fighterCursor: nav.at("seat", game.seat) || nav.at("public", game.seat),
      t,
      inert: help || distributing || nav.ending,
      hand,
      openPile: (name: string) => openPile(game.seat, name),
      inspect: details.bind,
      clear: details.clear,
      surrender:
        !game.result && surrender
          ? {
              cursor: nav.at("other", surrender.key),
              act: () => (leaving ? choose(surrender) : requestLeave(true)),
              cancel: leaving ? () => requestLeave(false) : undefined,
            }
          : undefined,
      truce:
        !game.result && !leaving && truce
          ? {
              cursor: nav.at("other", truce.key),
              label: truce.label,
              act: () => choose(truce),
            }
          : undefined,
      order: nav.order,
      moving: nav.moving,
      swapping: nav.swapping,
      sort:
        !game.result && game.player.hand.length > 1
          ? { toggle: nav.toggleSort, auto: nav.autoSort }
          : undefined,
      onOrder: nav.onOrder,
      cursor: nav.at("hand") ? nav.cursor : undefined,
      cardProps: (id: number) => {
        const card = handCard(interaction, id, hasPreview, orderedSelection);
        return {
          ...card,
          enabled: nav.swapping || nav.moving !== undefined || card.enabled,
          selected: nav.swapping ? nav.moving === id : card.selected,
          onClick: () => nav.selectCard(id),
        };
      },
      target: targetControl(game.seat),
      dimmed: targeting && !targetSeats.includes(game.seat),
      skills: game.player.skills.map((skill) => ({
        skill,
        cursor: nav.at("skill", skill),
        active: (selectedSkill ?? continuingSkill) === skill,
        select: interaction.available.includes(skill)
          ? () => selectSkill(skill)
          : undefined,
      })),
    },
  };
}
