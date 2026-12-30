import type { Action, Seat } from "@gec/engine/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { matchStore } from "../../../application/match/store";
import { useMatch } from "../../hooks/useMatch";
import { copy } from "../../i18n";
import { useInteraction } from "./hooks";
import { useNavigation } from "./navigation";
import { type Detail, useDetails } from "./useDetails";
import { zoneLabel } from "./zoneLabel";
export interface MatchProps {
  game: NonNullable<ReturnType<typeof matchStore.getState>["game"]>;
  help: boolean;
  closeHelp: () => void;
  autoSelectTarget: boolean;
}
export function usePlayerView({ game, help, autoSelectTarget }: MatchProps) {
  const { t } = useTranslation();

  const perspectives = useMatch((s) => s.perspectives);
  const switchSeat = useMatch((s) => s.switchSeat);
  const revision = useMatch((s) => s.decisionId);
  const locked = useMatch(
    (state) =>
      state.paused ||
      !!state.playback ||
      (state.busy &&
        !state.observation &&
        state.game?.waitingFor === undefined &&
        !(state.game?.duel && state.game.decision && !state.sendAction)),
  );
  const events = useMatch((state) => state.events);
  const submit = useMatch((state) => state.submit);
  const error = useMatch((state) => state.error);
  const [pile, setPile] = useState<{ seat: Seat; name: string }>();
  const [pilesOpen, setPilesOpen] = useState(false);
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
      submit(action);
    },
    revision,
  );
  const {
    state,
    selectedSkill,
    visible,
    actions,
    selectable,
    picked,
    cardPlay,
    targetOffers,
    direct,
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
  const choosing = state.kind === "chooseCards";
  const response = direct && !choosing ? picked[0] : undefined;
  const truce = actions.find(
    ({ action }) => action.kind === "mode" && action.option === "offerTruce",
  );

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
          label: copy(t, "action.preview"),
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
  const nav = useNavigation(
    game,
    interaction,
    details,
    hand,
    rows,
    locked || help || pilesOpen || !!pile,
    revision ?? game,
    () => {
      if (game.editablePiles) setPilesOpen(true);
    },
    leaving,
    (value) => setPendingSurrender(value ? game : undefined),
    truce,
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
    perspectives,
    switchSeat,
    revision,
    locked,
    events,
    error,
    pile,
    setPile,
    pilesOpen,
    setPilesOpen,
    setPendingSurrender,
    leaving,
    details,
    detail,
    interaction,
    activation,
    continuingSkill,
    preview,
    hasPreview,
    choosing,
    response,
    truce,
    distributing,
    rows,
    orderedSelection,
    hand,
    nav,
    choose,
    selectSkill,
    targeting,
    choosingTarget,
    optionProps,
    targetSeats,
    targetControl,
    pileCards,
  };
}
export type PlayerViewModel = ReturnType<typeof usePlayerView>;
