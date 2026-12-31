import {
  fighterAt,
  type GameMessage,
  isKnownCard,
  type Seat,
} from "@gec/engine/types";
import { Trans } from "react-i18next";
import { copy, entity, formatMessage } from "../../../game/messages";
import { phasePresentation } from "../../../game/presentation/phases";
import { offerTargets } from "../interaction/model";
import { EventMessage } from "../Log/MatchInfo";
import type { PlayerViewModel } from "../usePlayerView";
export function actionLabels(
  view: Pick<
    PlayerViewModel,
    | "game"
    | "t"
    | "interaction"
    | "activation"
    | "choosing"
    | "response"
    | "hand"
  >,
) {
  const { game, t, interaction, activation, choosing, response, hand } = view;
  const {
    available,
    selectedSkill,
    cardPlay,
    direct,
    conversion,
    apOptions,
    fixed,
  } = interaction;
  function apPreview(action: string, cost: number) {
    return copy(t, "match.apPreview", {
      action,
      remaining: game.player.fighter.ap - cost,
    });
  }
  const knownHand = hand.filter(isKnownCard);
  const selectedCard = knownHand.find(({ id }) => id === cardPlay.card);
  const selectedKind = selectedCard?.kind;
  const responseCard = knownHand.find(({ id }) => id === response);
  const renderPrompt = (message: GameMessage, seats?: Seat[]) => {
    if (
      !(
        "character" in message ||
        "characters" in message ||
        "face" in message ||
        "point" in message ||
        "card" in message
      )
    )
      return formatMessage(t, message);
    const shown = seats?.map(
      (seat) => fighterAt(game.fighters, seat).generals?.shown ?? 3,
    );
    return <EventMessage event={{ message, seats, shown }} />;
  };
  const phase = phasePresentation[game.phase];

  const renderConfirmation = () => {
    if (fixed) {
      return renderPrompt(fixed.label, offerTargets(fixed));
    }
    if (choosing) {
      return copy(t, "match.action.confirmSelection");
    }
    if (selectedSkill && !direct && !apOptions.length) {
      return copy(t, "match.skill.useSkill", {
        skill: entity(t, "skills", selectedSkill, "name"),
      });
    }
    return copy(t, "common.confirm");
  };
  const renderHeading = () => {
    if (responseCard) {
      return (
        <Trans
          i18nKey={
            game.decision?.kind === "guardPrompt" ||
            game.decision?.kind === "useTrickResponse"
              ? "ui.match.action.confirmUseResponse"
              : "ui.match.action.confirmCardResponse"
          }
          components={{
            face: (
              <EventMessage
                event={{
                  message: {
                    kind: "card",
                    face: {
                      ...responseCard,
                      kind: conversion ?? responseCard.kind,
                    },
                  },
                }}
              />
            ),
          }}
        />
      );
    }
    if (selectedSkill) {
      return copy(t, "match.skill.useSkill", {
        skill: entity(t, "skills", selectedSkill, "name"),
      });
    }
    if (activation && available.length > 1) {
      return copy(t, "match.skill.chooseSkill");
    }
    if (game.decision) {
      return renderPrompt(
        game.decision,
        game.rescueTarget === undefined ? undefined : [game.rescueTarget],
      );
    }
    return copy(t, phase.heading);
  };
  return {
    renderHeading,
    renderPrompt,
    renderConfirmation,
    apPreview,
    phase,
    selectedKind,
    selectedCard,
  };
}
