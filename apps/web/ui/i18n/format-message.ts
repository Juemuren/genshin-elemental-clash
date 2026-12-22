import type { Card, GameMessage } from "@gec/engine/types";
import type { TFunction } from "i18next";
import { messageKeys } from "./message-keys";
import {
  cardFace,
  copy,
  type EntityGroup,
  entity,
  type InterpolationValues,
} from "./text";

type EntityField = readonly [EntityGroup, "name"?];
const entityFields: Readonly<Partial<Record<string, EntityField>>> = {
  character: ["characters", "name"],
  opponent: ["characters", "name"],
  target: ["characters", "name"],
  skill: ["skills", "name"],
  card: ["cards", "name"],
  phase: ["phases"],
  result: ["results"],
  status: ["statuses", "name"],
  element: ["elements"],
  reaction: ["reactions", "name"],
  point: ["points", "name"],
};

function namedFace(t: TFunction, card: Card) {
  return copy(t, "card.namedFace", {
    face: cardFace(t, card, true),
    name: entity(t, "cards", card.kind, "name"),
  });
}

function damageType(t: TFunction, type: string) {
  return type === "physical"
    ? copy(t, "card.physical")
    : copy(t, "card.elemental", { element: entity(t, "elements", type) });
}

export type MessageEntity = {
  group:
    | "characters"
    | "skills"
    | "cards"
    | "statuses"
    | "reactions"
    | "points";
  id: string;
  face?: Card;
  general?: "main" | "deputy";
};
type RenderEntity = (item: MessageEntity) => string;

function messageValues(
  t: TFunction,
  message: GameMessage,
  render?: RenderEntity,
): InterpolationValues {
  const { kind: _kind, ...context } = message;
  const values: InterpolationValues = {};
  function character(id: string, general?: MessageEntity["general"]) {
    return render
      ? render({ group: "characters", id, general })
      : entity(t, "characters", id, "name");
  }

  function characterName(value: string) {
    const [main = value, deputy] = value.split(" / ");
    return deputy
      ? [character(main, "main"), character(deputy, "deputy")].join(" | ")
      : character(main);
  }

  for (const [key, value] of Object.entries(context)) {
    if (key === "skill" && message.kind === "judged" && message.delayed)
      continue;
    const field = entityFields[key];
    if (typeof value === "string") {
      const group = field?.[0];
      if (group === "characters") {
        values[key] = characterName(value);
        continue;
      }
      if (
        render &&
        (group === "skills" ||
          group === "cards" ||
          group === "statuses" ||
          group === "reactions" ||
          group === "points")
      ) {
        values[key] = render({ group, id: value });
      } else if (field) {
        values[key] = entity(t, field[0], value, field[1]);
      } else {
        values[key] = value;
      }
    } else if (typeof value === "number") values[key] = value;
  }
  if (message.kind === "judged" && message.delayed)
    values.skill = render
      ? render({
          group: "cards",
          id: message.delayed.kind,
          face: message.delayed,
        })
      : entity(t, "cards", message.delayed.kind, "name");
  if ("materials" in message)
    values.materials = message.materials
      .map((face) =>
        render
          ? render({ group: "cards", id: face.kind, face })
          : namedFace(t, face),
      )
      .join("、");
  if ("face" in message)
    values.face = render
      ? render({ group: "cards", id: message.face.kind, face: message.face })
      : namedFace(t, message.face);
  if ("reason" in message)
    values.reason = formatMessage(t, message.reason, render);
  if ("characters" in message)
    values.characters = message.characters
      .map(characterName)
      .join(
        render && (message.kind === "played" || message.kind === "convertedUse")
          ? ""
          : "、",
      );
  if ("damageType" in message)
    values.damageType = damageType(t, message.damageType);
  return values;
}

export function formatMessage(
  t: TFunction,
  message: GameMessage,
  render?: RenderEntity,
  cards?: readonly Card[],
): string {
  const values = messageValues(t, message, render);
  if (message.kind === "duel") {
    const { first, second } = message;
    const faceLabel = (face: Card) =>
      render
        ? render({ group: "cards", id: face.kind, face })
        : namedFace(t, face);
    if (cards?.[0]) values.first = faceLabel(cards[0]);
    if (cards?.[1]) values.second = faceLabel(cards[1]);
    if (first > second) return t("messages.duelWon", values);
    if (first < second) return t("messages.duelLost", values);
  }
  if (message.kind === "selectCards" && (message.skill || message.card))
    return String(values.skill ?? values.card);
  return t(messageKeys[message.kind], values);
}
