import type {
  Card,
  CharacterRef,
  EventMessage,
  FinishReason,
} from "@gec/engine/types";
import type { TFunction } from "i18next";
import {
  type InterpolationValues,
  message,
  text,
} from "../../shared/i18n/translator";
import type messages from "./locales/zh-CN/messages.json";
import { entity } from "./text";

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
  | "skillSummary"
  | "judgmentResult"
  | "showResult"
) &
  keyof typeof messages.events;

function attached(character: string, element: string) {
  return message("match.element.attached.event", { character, element });
}

export type LogLine =
  | ReturnType<typeof attached>
  | {
      key: `messages.events.${EventTemplate}`;
      values: InterpolationValues;
    };

interface EventRenderer {
  character: (value: CharacterRef) => string;
  face: (card: Card) => string;
  named: (group: NamedGroup, id: string) => string;
  reason: (reason: FinishReason) => string;
  rich: boolean;
}

const resultTemplates: Partial<Record<EventMessage["kind"], EventTemplate>> = {
  skillActivated: "continued",
  judged: "judgmentResult",
  showCards: "showResult",
};

function duelTemplate(first: Card, second: Card): EventTemplate {
  if (first.rank > second.rank) return "duelWon";
  if (first.rank < second.rank) return "duelLost";
  return "duel";
}

export function formatEvent(
  t: TFunction,
  event: EventMessage,
  { character, face, named, reason, rich }: EventRenderer,
  cards?: readonly Card[],
  compact = false,
): LogLine {
  if (event.kind === "attached")
    return attached(
      character(event.character),
      entity(t, "elements", event.element),
    );
  const line = (
    values: InterpolationValues,
    key: EventTemplate = compact
      ? (resultTemplates[event.kind] ?? event.kind)
      : event.kind,
  ): LogLine => ({ key: `messages.events.${key}`, values });
  const skillResult = (values: InterpolationValues): LogLine => {
    const result = line(values);
    if (compact) return result;
    return {
      key: "messages.events.skillSummary",
      values: {
        heading: t("messages.events.skillActivated", values),
        result: t(result.key, values),
      },
    };
  };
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
      return line({
        ...actor,
        characters: event.characters.map(character).join(rich ? "" : "、"),
        face: face(event.face),
      });
    case "convertedUse":
      return skillResult({
        ...actor,
        characters: event.characters.map(character).join(rich ? "" : "、"),
        face: face(event.face),
        skill: named("skills", event.skill),
        materials: event.materials.map(face).join("、"),
      });
    case "convertedResponse":
      return skillResult({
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
      return line({
        ...actor,
        skill: event.delayed
          ? face(event.delayed)
          : named("skills", event.skill),
        face: face(event.face),
      });
    case "judgmentReplaced":
      return skillResult({
        ...actor,
        skill: named("skills", event.skill),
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
      return skillResult({
        ...pair,
        skill: named("skills", event.skill),
        count: event.count,
        materials: event.materials?.map(face).join("、") ?? "",
      });
    case "skillDraw":
      return skillResult({
        ...pair,
        skill: named("skills", event.skill),
        count: event.count,
      });
    case "placedAbove":
      return skillResult({
        ...pair,
        skill: named("skills", event.skill),
        materials: event.materials.map(face).join("、"),
        pile: event.pile,
      });
    case "placedAboveHidden":
      return skillResult({
        ...pair,
        skill: named("skills", event.skill),
        count: event.count,
        pile: event.pile,
      });
    case "skillActivated":
      return line({ ...actor, skill: named("skills", event.skill) });
    case "damagePrevented":
      return skillResult({ ...actor, skill: named("skills", event.skill) });
    case "discarded":
    case "autoDiscard":
      return line({
        ...actor,
        count: event.count,
        cards: cards?.map(face).join("") ?? "",
      });
    case "duel":
      return line(
        { ...pair, first: face(event.first), second: face(event.second) },
        duelTemplate(event.first, event.second),
      );
    case "phase":
      return line({ ...actor, phase: entity(t, "phases", event.phase) });
    case "finished":
      return line({
        result: entity(t, "results", event.result),
        reason: reason(event.reason),
      });
    case "reacted":
      return line({ ...actor, reaction: named("reactions", event.reaction) });
    case "damaged":
      return line({
        ...actor,
        amount: event.amount,
        damageType:
          event.damageType === "physical"
            ? text(t, "rules.damage.physical.name")
            : text(t, "rules.damage.elemental.name", {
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
    default:
      return event satisfies never;
  }
}
