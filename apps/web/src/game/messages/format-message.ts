import type {
  Card,
  CharacterRef,
  EventMessage,
  GameMessage,
} from "@gec/engine/types";
import type { TFunction } from "i18next";
import { type InterpolationValues, text } from "../../shared/i18n/translator";
import { formatEvent, type NamedGroup } from "./event-formats";
import { messageKeys } from "./message-keys";
import { cardFace, entity } from "./text";

function namedFace(t: TFunction, card: Card) {
  return text(t, "card.face.named.label", {
    face: cardFace(t, card, true),
    name: entity(t, "cards", card.kind, "name"),
  });
}

export type MessageEntity = {
  group: "characters" | NamedGroup;
  id: string;
  face?: Card;
  character?: CharacterRef;
  general?: "main" | "deputy";
};
type RenderEntity = (item: MessageEntity) => string;

function isEvent(message: GameMessage): message is EventMessage {
  return !Object.hasOwn(messageKeys, message.kind);
}

export function formatMessage(
  t: TFunction,
  message: GameMessage,
  render?: RenderEntity,
  cards?: readonly Card[],
  compact = false,
): string {
  function characterName(value: string | CharacterRef) {
    const ref = typeof value === "string" ? undefined : value;
    const name = typeof value === "string" ? value : value.id;
    const [main = name, deputy] = name.split(" / ");
    function character(id: string, general?: MessageEntity["general"]) {
      return render
        ? render({ group: "characters", id, general, character: ref })
        : entity(t, "characters", id, "name");
    }
    return deputy
      ? [character(main, "main"), character(deputy, "deputy")].join(" | ")
      : character(main);
  }
  const face = (card: Card) =>
    render
      ? render({ group: "cards", id: card.kind, face: card })
      : namedFace(t, card);
  const named = (group: NamedGroup, id: string) =>
    render ? render({ group, id }) : entity(t, group, id, "name");
  if (isEvent(message)) {
    const line = formatEvent(
      t,
      message,
      {
        character: characterName,
        face,
        named,
        reason: (reason) => formatMessage(t, reason, render),
        rich: !!render,
      },
      cards,
      compact,
    );
    const values: InterpolationValues = line.values;
    return t(line.key, values);
  }

  const values: InterpolationValues = {};
  if ("character" in message)
    values.character = characterName(message.character);
  if ("skill" in message && message.skill)
    values.skill = named("skills", message.skill);
  if ("card" in message && message.card)
    values.card = named("cards", message.card);
  if ("point" in message) values.point = named("points", message.point);
  if ("element" in message)
    values.element = entity(t, "elements", message.element);
  if ("option" in message) values.option = message.option;
  if ("prompt" in message) values.prompt = message.prompt;
  if ("count" in message) values.count = message.count;
  if ("amount" in message) values.amount = message.amount;
  if (message.kind === "deckSplit") {
    values.top = message.top;
    values.bottom = message.bottom;
  }
  if ("characters" in message)
    values.characters = message.characters.map(characterName).join("、");
  if ("face" in message) values.face = face(message.face);
  if (message.kind === "selectCards" && (message.skill || message.card))
    return String(values.skill ?? values.card);
  return t(messageKeys[message.kind], values);
}
