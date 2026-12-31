import type {
  Card,
  CharacterRef,
  EventMessage,
  GameMessage,
} from "@gec/engine/types";
import type { TFunction } from "i18next";
import { renderLine, text } from "../../shared/i18n/translator";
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
  function selectCards(message: Extract<GameMessage, { kind: "selectCards" }>) {
    if (message.skill) return named("skills", message.skill);
    if (message.card) return named("cards", message.card);
    return text(t, messageKeys[message.kind]);
  }
  if (isEvent(message)) {
    return renderLine(
      t,
      formatEvent(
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
      ),
    );
  }
  // biome-ignore lint/nursery/useExhaustiveSwitchCases: 事件已交给 formatEvent，其余消息由下方的 satisfies never 检查。
  switch (message.kind) {
    case "deckExhausted":
    case "missingObjective":
    case "roundLimit":
    case "truce":
    case "chooseEffectOption":
    case "dodgePrompt":
    case "illegalAction":
    case "playResponse":
    case "useTrickResponse":
    case "confirmCardSelection":
    case "confirmDiscard":
    case "confirmOrder":
    case "endPlay":
    case "pass":
    case "skipDraw":
    case "surrender":
      return text(t, messageKeys[message.kind]);
    case "surrendered":
    case "rescuePrompt":
      return text(t, messageKeys[message.kind], {
        character: characterName(message.character),
      });
    case "auraResponse":
      return text(t, messageKeys[message.kind], {
        element: entity(t, "elements", message.element),
      });
    case "chooseSkillTarget":
    case "deckOrderPrompt":
    case "replaceJudgmentPrompt":
    case "skill":
      return text(t, messageKeys[message.kind], {
        skill: named("skills", message.skill),
      });
    case "guardPrompt":
      return text(t, messageKeys[message.kind], { amount: message.amount });
    case "modePrompt":
      return text(t, messageKeys[message.kind], { prompt: message.prompt });
    case "orderCards":
    case "skillCardCount":
      return text(t, messageKeys[message.kind], {
        skill: named("skills", message.skill),
        count: message.count,
      });
    case "selectCards":
      return selectCards(message);
    case "card":
    case "playCard":
      return text(t, messageKeys[message.kind], { face: face(message.face) });
    case "deckSplit":
      return text(t, messageKeys[message.kind], {
        top: message.top,
        bottom: message.bottom,
      });
    case "draw":
    case "skillApOption":
      return text(t, messageKeys[message.kind], { count: message.count });
    case "effectOption":
    case "modeOption":
      return text(t, messageKeys[message.kind], { option: message.option });
    case "playCardAtTarget":
      return text(t, messageKeys[message.kind], {
        character: characterName(message.character),
        face: face(message.face),
      });
    case "skillTargetOption":
      return text(t, messageKeys[message.kind], {
        characters: message.characters.map(characterName).join("、"),
        skill: named("skills", message.skill),
      });
    case "targetOption":
      return text(t, messageKeys[message.kind], {
        characters: message.characters.map(characterName).join("、"),
      });
    case "usePoint":
      return text(t, messageKeys[message.kind], {
        point: named("points", message.point),
      });
    default:
      return message satisfies never;
  }
}
