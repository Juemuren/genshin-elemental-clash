import type {
  Card,
  CharacterRef,
  EventMessage,
  FinishReason,
} from "@gec/engine/types";
import type { TFunction } from "i18next";
import {
  type MessageLine,
  message,
  renderLine,
  text,
} from "../../shared/i18n/translator";
import { entity } from "./text";

export type NamedGroup =
  | "skills"
  | "cards"
  | "statuses"
  | "reactions"
  | "points";

type EventTemplate =
  | EventMessage["kind"]
  | "duelWon"
  | "duelLost"
  | "continued"
  | "skillSummary"
  | "judgmentResult"
  | "showResult";
export type LogLine = MessageLine<`messages.events.${EventTemplate}`>;

interface EventRenderer {
  character: (value: CharacterRef) => string;
  face: (card: Card) => string;
  named: (group: NamedGroup, id: string) => string;
  reason: (reason: FinishReason) => string;
  rich: boolean;
}

function duelKey(first: Card, second: Card) {
  if (first.rank > second.rank) return "messages.events.duelWon";
  if (first.rank < second.rank) return "messages.events.duelLost";
  return "messages.events.duel";
}

export function formatEvent(
  t: TFunction,
  event: EventMessage,
  { character, face, named, reason, rich }: EventRenderer,
  cards?: readonly Card[],
  compact = false,
): LogLine {
  function skillResult(
    source: { character: CharacterRef; skill: string },
    result: LogLine,
  ): LogLine {
    if (compact) return result;
    return message("messages.events.skillSummary", {
      heading: text(t, "messages.events.skillActivated", {
        character: character(source.character),
        skill: named("skills", source.skill),
      }),
      result: renderLine(t, result),
    });
  }
  function judged(event: Extract<EventMessage, { kind: "judged" }>) {
    if (compact)
      return message("messages.events.judgmentResult", {
        face: face(event.face),
      });
    return message("messages.events.judged", {
      character: character(event.character),
      skill: event.delayed ? face(event.delayed) : named("skills", event.skill),
      face: face(event.face),
    });
  }
  function showCards(event: Extract<EventMessage, { kind: "showCards" }>) {
    if (compact)
      return message("messages.events.showResult", {
        materials: event.materials.map(face).join("、"),
      });
    return message("messages.events.showCards", {
      character: character(event.character),
      materials: event.materials.map(face).join("、"),
    });
  }
  switch (event.kind) {
    case "attached":
      return message("messages.events.attached", {
        character: character(event.character),
        element: entity(t, "elements", event.element),
      });
    case "autoDiscard":
      return message("messages.events.autoDiscard", {
        character: character(event.character),
        count: event.count,
        cards: cards?.map(face).join("") ?? "",
      });
    case "convertedResponse":
      return skillResult(
        event,
        message("messages.events.convertedResponse", {
          materials: event.materials.map(face).join("、"),
          face: face(event.face),
        }),
      );
    case "convertedUse":
      return skillResult(
        event,
        message("messages.events.convertedUse", {
          materials: event.materials.map(face).join("、"),
          face: face(event.face),
          characters: event.characters.map(character).join(rich ? "" : "、"),
        }),
      );
    case "damagePrevented":
      return skillResult(event, message("messages.events.damagePrevented"));
    case "damaged":
      return message("messages.events.damaged", {
        character: character(event.character),
        amount: event.amount,
        damageType:
          event.damageType === "physical"
            ? text(t, "rules.damage.physical.name")
            : text(t, "rules.damage.elemental.name", {
                element: entity(t, "elements", event.damageType),
              }),
      });
    case "died":
      return message("messages.events.died", {
        character: character(event.character),
      });
    case "discarded":
      return message("messages.events.discarded", {
        character: character(event.character),
        count: event.count,
        cards: cards?.map(face).join("") ?? "",
      });
    case "discardedCard":
      return message("messages.events.discardedCard", {
        character: character(event.character),
        face: face(event.face),
      });
    case "distanceSet":
      return message("messages.events.distanceSet", {
        skill: named("skills", event.skill),
        character: character(event.character),
        distance: event.distance,
      });
    case "dodged":
      return message("messages.events.dodged", {
        character: character(event.character),
        card: named("cards", event.card),
      });
    case "drew":
      return message("messages.events.drew", {
        character: character(event.character),
        count: event.count,
      });
    case "duel":
      return message(duelKey(event.first, event.second), {
        character: character(event.character),
        first: face(event.first),
        opponent: character(event.opponent),
        second: face(event.second),
      });
    case "dying":
      return message("messages.events.dying", {
        character: character(event.character),
        status: named("statuses", event.status),
      });
    case "finished":
      return message("messages.events.finished", {
        reason: reason(event.reason),
        result: entity(t, "results", event.result),
      });
    case "gainedCardsFrom":
      return message("messages.events.gainedCardsFrom", {
        character: character(event.character),
        opponent: character(event.opponent),
        count: event.count,
      });
    case "healed":
      return message("messages.events.healed", {
        character: character(event.character),
        amount: event.amount,
      });
    case "judged":
      return judged(event);
    case "judgmentReplaced":
      return skillResult(
        event,
        message("messages.events.judgmentReplaced", {
          face: face(event.face),
        }),
      );
    case "phase":
      return message("messages.events.phase", {
        character: character(event.character),
        phase: entity(t, "phases", event.phase),
      });
    case "placedAbove":
      return skillResult(
        event,
        message("messages.events.placedAbove", {
          materials: event.materials.map(face).join("、"),
          opponent: character(event.opponent),
          pile: event.pile,
        }),
      );
    case "placedAboveHidden":
      return skillResult(
        event,
        message("messages.events.placedAboveHidden", {
          count: event.count,
          opponent: character(event.opponent),
          pile: event.pile,
        }),
      );
    case "played":
      return message("messages.events.played", {
        character: character(event.character),
        characters: event.characters.map(character).join(rich ? "" : "、"),
        face: face(event.face),
      });
    case "playedResponse":
      return message("messages.events.playedResponse", {
        character: character(event.character),
        face: face(event.face),
      });
    case "pointHpLost":
      return message("messages.events.pointHpLost", {
        character: character(event.character),
        point: named("points", event.point),
        amount: event.amount,
      });
    case "pointsGained":
      return message("messages.events.pointsGained", {
        character: character(event.character),
        count: event.count,
        point: named("points", event.point),
      });
    case "pointsLost":
      return message("messages.events.pointsLost", {
        character: character(event.character),
        count: event.count,
        point: named("points", event.point),
      });
    case "reacted":
      return message("messages.events.reacted", {
        character: character(event.character),
        reaction: named("reactions", event.reaction),
      });
    case "rescued":
      return message("messages.events.rescued", {
        character: character(event.character),
        card: named("cards", event.card),
      });
    case "reshuffled":
      return message("messages.events.reshuffled");
    case "restored":
      return message("messages.events.restored", {
        character: character(event.character),
        amount: event.amount,
      });
    case "revealed":
      return message("messages.events.revealed", {
        character: character(event.character),
      });
    case "showCards":
      return showCards(event);
    case "skillActivated":
      return message(
        compact
          ? "messages.events.continued"
          : "messages.events.skillActivated",
        {
          character: character(event.character),
          skill: named("skills", event.skill),
        },
      );
    case "skillCardsGained":
      return skillResult(
        event,
        message("messages.events.skillCardsGained", {
          opponent: character(event.opponent),
          count: event.count,
          materials: event.materials?.map(face).join("、") ?? "",
        }),
      );
    case "skillDraw":
      return skillResult(
        event,
        message("messages.events.skillDraw", {
          opponent: character(event.opponent),
          count: event.count,
        }),
      );
    case "skippedTurn":
      return message("messages.events.skippedTurn", {
        character: character(event.character),
      });
    case "started":
      return message("messages.events.started");
    case "statusApplied":
      return message("messages.events.statusApplied", {
        character: character(event.character),
        status: named("statuses", event.status),
      });
    case "statusCleared":
      return message("messages.events.statusCleared", {
        character: character(event.character),
        status: named("statuses", event.status),
      });
    default:
      return event satisfies never;
  }
}
