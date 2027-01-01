import {
  type Card,
  fighterAt,
  type GameMessage,
  type Offer,
  type Seat,
} from "@gec/engine/types";
import type { TFunction } from "i18next";
import { entity, formatMessage } from "../../../game/messages";
import type { Game } from "../../../game/perspective";
import { phasePresentation } from "../../../game/presentation/phases";
import { rich, text } from "../../../shared/i18n/translator";
import { offerTargets } from "../interaction/model";
import { EventMessage } from "../Log/MatchInfo";

export function actionLabels(
  t: TFunction,
  {
    phase: currentPhase,
    decision,
    rescueTarget,
    fighters,
    ap,
    responseCard,
    conversion,
    selectedSkill,
    choosing,
    fixed,
    chooseSkill,
    confirmSkill,
  }: Pick<Game, "phase" | "decision" | "rescueTarget" | "fighters"> & {
    ap: number;
    responseCard?: Card;
    conversion?: string;
    selectedSkill?: string;
    choosing: boolean;
    fixed?: Offer;
    chooseSkill: boolean;
    confirmSkill: boolean;
  },
) {
  function apPreview(action: string, cost: number) {
    return text(t, "match.ap.preview.hint", {
      action,
      remaining: ap - cost,
    });
  }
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
      (seat) => fighterAt(fighters, seat).generals?.shown ?? 3,
    );
    return <EventMessage event={{ message, seats, shown }} />;
  };
  const phase = phasePresentation[currentPhase];

  const renderConfirmation = () => {
    if (fixed) {
      return renderPrompt(fixed.label, offerTargets(fixed));
    }
    if (choosing) {
      return text(t, "match.selection.confirmSelection.action");
    }
    if (selectedSkill && confirmSkill) {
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
        decision?.kind === "guardPrompt" ||
          decision?.kind === "useTrickResponse"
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
    if (chooseSkill) {
      return text(t, "match.skill.chooseSkill.title");
    }
    if (decision) {
      return renderPrompt(
        decision,
        rescueTarget === undefined ? undefined : [rescueTarget],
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
  };
}
