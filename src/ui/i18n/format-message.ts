import type { TFunction } from "i18next";
import type { Card, GameMessage } from "../../engine/types";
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
  status: ["statuses"],
  element: ["elements"],
  reaction: ["reactions"],
  suit: ["suits"],
};

function namedFace(t: TFunction, card: Card) {
  return copy(t, "namedFace", {
    face: cardFace(t, card, true),
    name: entity(t, "cards", card.kind, "name"),
  });
}

function damageType(t: TFunction, type: string) {
  return type === "physical"
    ? copy(t, "physical")
    : copy(t, "elemental", { element: entity(t, "elements", type) });
}

function messageValues(
  t: TFunction,
  message: GameMessage,
): InterpolationValues {
  const { kind: _kind, ...context } = message;
  const values: InterpolationValues = {};
  for (const [key, value] of Object.entries(context)) {
    const field = entityFields[key];
    if (typeof value === "string") {
      values[key] = field ? entity(t, field[0], value, field[1]) : value;
    } else if (typeof value === "number") values[key] = value;
  }
  if ("face" in message) values.face = namedFace(t, message.face);
  if ("reason" in message) values.reason = formatMessage(t, message.reason);
  if ("black" in message)
    values.black = copy(t, message.black ? "black" : "red");
  if ("characters" in message)
    values.characters = message.characters
      .map((character) => entity(t, "characters", character, "name"))
      .join("、");
  if ("damageType" in message)
    values.damageType = damageType(t, message.damageType);
  return values;
}

export function formatMessage(t: TFunction, message: GameMessage): string {
  return t(messageKeys[message.kind], messageValues(t, message));
}
