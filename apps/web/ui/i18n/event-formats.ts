import type {
  Card,
  CharacterRef,
  EventMessage,
  FinishReason,
} from "@gec/engine/types";
import type { TFunction } from "i18next";
import type messages from "./locales/zh-CN/messages.json";
import { copy, entity, type InterpolationValues } from "./text";

export type NamedGroup =
  | "skills"
  | "cards"
  | "statuses"
  | "reactions"
  | "points";

type EventTemplate = (
  | EventMessage["kind"]
  | "duelWon"
  | "duelLost"
  | "continued"
  | "gainResult"
  | "drawResult"
  | "showResult"
  | "placedResult"
  | "hiddenResult"
) &
  keyof typeof messages.events;

export interface LogLine {
  key: `messages.events.${EventTemplate}`;
  values: InterpolationValues;
}

interface EventRenderer {
  character: (value: CharacterRef) => string;
  face: (card: Card) => string;
  named: (group: NamedGroup, id: string) => string;
  reason: (reason: FinishReason) => string;
  rich: boolean;
}

const resultTemplates: Partial<Record<EventMessage["kind"], EventTemplate>> = {
  skillActivated: "continued",
  skillCardsGained: "gainResult",
  skillDraw: "drawResult",
  showCards: "showResult",
  placedAbove: "placedResult",
  placedAboveHidden: "hiddenResult",
};

export function formatEvent(
  t: TFunction,
  event: EventMessage,
  { character, face, named, reason, rich }: EventRenderer,
  cards?: readonly Card[],
  compact = false,
): LogLine {
  const line = (
    values: InterpolationValues,
    key: EventTemplate = compact
      ? (resultTemplates[event.kind] ?? event.kind)
      : event.kind,
  ): LogLine => ({ key: `messages.events.${key}`, values });
  const actor: InterpolationValues =
    "character" in event ? { character: character(event.character) } : {};
  const pair =
    "opponent" in event
      ? { ...actor, opponent: character(event.opponent) }
      : actor;
  switch (event.kind) {
    case "started":
    case "reshuffled":
    case "revealed":
    case "skippedTurn":
    case "died":
      return line(actor);
    case "played":
    case "convertedUse":
      return line({
        ...actor,
        characters: event.characters.map(character).join(rich ? "" : "、"),
        face: face(event.face),
        ...(event.kind === "convertedUse"
          ? {
              skill: named("skills", event.skill),
              materials: event.materials.map(face).join("、"),
            }
          : {}),
      });
    case "convertedResponse":
      return line({
        ...actor,
        skill: named("skills", event.skill),
        materials: event.materials.map(face).join("、"),
        face: face(event.face),
      });
    case "playedResponse":
    case "discardedCard":
      return line({ ...actor, face: face(event.face) });
    case "gainedCardsFrom":
      return line({ ...pair, count: event.count });
    case "judged":
    case "judgmentReplaced":
      return line({
        ...actor,
        skill:
          event.kind === "judged" && event.delayed
            ? face(event.delayed)
            : named("skills", event.skill),
        face: face(event.face),
      });
    case "drew":
      return line({ ...actor, count: event.count });
    case "healed":
    case "restored":
      return line({ ...actor, amount: event.amount });
    case "statusCleared":
    case "statusApplied":
    case "dying":
      return line({ ...actor, status: named("statuses", event.status) });
    case "showCards":
      return line({
        ...actor,
        materials: event.materials.map(face).join("、"),
      });
    case "pointHpLost":
      return line({
        ...actor,
        point: named("points", event.point),
        amount: event.amount,
      });
    case "pointsGained":
    case "pointsLost":
      return line({
        ...actor,
        point: named("points", event.point),
        count: event.count,
      });
    case "skillCardsGained":
      return line({
        ...pair,
        skill: named("skills", event.skill),
        count: event.count,
        materials: event.materials?.map(face).join("、") ?? "",
      });
    case "skillDraw":
      return line({
        ...pair,
        skill: named("skills", event.skill),
        count: event.count,
      });
    case "placedAbove":
      return line({
        ...pair,
        skill: named("skills", event.skill),
        materials: event.materials.map(face).join("、"),
        pile: event.pile,
      });
    case "placedAboveHidden":
      return line({
        ...pair,
        skill: named("skills", event.skill),
        count: event.count,
        pile: event.pile,
      });
    case "skillActivated":
    case "damagePrevented":
      return line({ ...actor, skill: named("skills", event.skill) });
    case "discarded":
    case "autoDiscard":
      return line({
        ...actor,
        count: event.count,
        cards: cards?.map(face).join("") ?? "",
      });
    case "duel": {
      const { first, second } = event;
      const values = { ...pair, first: face(first), second: face(second) };
      if (first.rank > second.rank) return line(values, "duelWon");
      if (first.rank < second.rank) return line(values, "duelLost");
      return line(values);
    }
    case "phase":
      return line({ ...actor, phase: entity(t, "phases", event.phase) });
    case "finished":
      return line({
        result: entity(t, "results", event.result),
        reason: reason(event.reason),
      });
    case "attached":
      return line({ ...actor, element: entity(t, "elements", event.element) });
    case "reacted":
      return line({ ...actor, reaction: named("reactions", event.reaction) });
    case "damaged":
      return line({
        ...actor,
        amount: event.amount,
        damageType:
          event.damageType === "physical"
            ? copy(t, "card.physical")
            : copy(t, "card.elemental", {
                element: entity(t, "elements", event.damageType),
              }),
      });
    case "dodged":
    case "rescued":
      return line({ ...actor, card: named("cards", event.card) });
    case "distanceSet":
      return line({
        ...actor,
        skill: named("skills", event.skill),
        distance: event.distance,
      });
  }
}
