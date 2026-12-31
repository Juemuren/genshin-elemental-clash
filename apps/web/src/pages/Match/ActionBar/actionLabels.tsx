import {
  fighterAt,
  type GameMessage,
  isKnownCard,
  type Seat,
} from "@gec/engine/types";
import { entity, formatMessage } from "../../../game/messages";
import { phasePresentation } from "../../../game/presentation/phases";
import { rich, text } from "../../../shared/i18n/translator";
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
    return text(t, "match.ap.preview.hint", {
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
      return text(t, "match.selection.confirmSelection.action");
    }
    if (selectedSkill && !direct && !apOptions.length) {
      return text(t, "match.skill.useSkill.action", {
        skill: entity(t, "skills", selectedSkill, "name"),
      });
    }
    return text(t, "shared.confirm.action");
  };
  const renderHeading = () => {
    if (responseCard) {
      return rich(
        t,
        game.decision?.kind === "guardPrompt" ||
          game.decision?.kind === "useTrickResponse"
          ? "match.selection.confirmUseResponse.prompt"
          : "match.selection.confirmCardResponse.prompt",
        {},
        {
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
        },
      );
    }
    if (selectedSkill) {
      return text(t, "match.skill.useSkill.action", {
        skill: entity(t, "skills", selectedSkill, "name"),
      });
    }
    if (activation && available.length > 1) {
      return text(t, "match.skill.chooseSkill.title");
    }
    if (game.decision) {
      return renderPrompt(
        game.decision,
        game.rescueTarget === undefined ? undefined : [game.rescueTarget],
      );
    }
    return text(t, phase.heading);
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
