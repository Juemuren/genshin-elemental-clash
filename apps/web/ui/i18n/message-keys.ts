import type {
  EventMessage,
  FinishReason,
  GameMessage,
} from "@gec/engine/types";
import type messages from "./locales/zh-CN/messages.json";

type MessageKind = Exclude<GameMessage, EventMessage>["kind"];
type MessageKey<K extends MessageKind> = K extends FinishReason["kind"]
  ? `messages.events.${K & keyof typeof messages.events}`
  :
      | `messages.prompts.${K & keyof typeof messages.prompts}`
      | `messages.options.${K & keyof typeof messages.options}`;

export const messageKeys = {
  deckExhausted: "messages.events.deckExhausted",
  missingObjective: "messages.events.missingObjective",
  roundLimit: "messages.events.roundLimit",
  surrendered: "messages.events.surrendered",
  truce: "messages.events.truce",
  auraResponse: "messages.prompts.auraResponse",
  chooseEffectOption: "messages.prompts.chooseEffectOption",
  chooseSkillTarget: "messages.prompts.chooseSkillTarget",
  deckOrderPrompt: "messages.prompts.deckOrderPrompt",
  dodgePrompt: "messages.prompts.dodgePrompt",
  guardPrompt: "messages.prompts.guardPrompt",
  illegalAction: "messages.prompts.illegalAction",
  modePrompt: "messages.prompts.modePrompt",
  orderCards: "messages.prompts.orderCards",
  playResponse: "messages.prompts.playResponse",
  replaceJudgmentPrompt: "messages.prompts.replaceJudgmentPrompt",
  rescuePrompt: "messages.prompts.rescuePrompt",
  selectCards: "messages.prompts.selectCards",
  useTrickResponse: "messages.prompts.useTrickResponse",
  card: "messages.options.card",
  confirmCardSelection: "messages.options.confirmCardSelection",
  confirmDiscard: "messages.options.confirmDiscard",
  confirmOrder: "messages.options.confirmOrder",
  deckSplit: "messages.options.deckSplit",
  draw: "messages.options.draw",
  effectOption: "messages.options.effectOption",
  endPlay: "messages.options.endPlay",
  modeOption: "messages.options.modeOption",
  pass: "messages.options.pass",
  playCard: "messages.options.playCard",
  playCardAtTarget: "messages.options.playCardAtTarget",
  skill: "messages.options.skill",
  skillApOption: "messages.options.skillApOption",
  skillCardCount: "messages.options.skillCardCount",
  skillTargetOption: "messages.options.skillTargetOption",
  skipDraw: "messages.options.skipDraw",
  surrender: "messages.options.surrender",
  targetOption: "messages.options.targetOption",
  usePoint: "messages.options.usePoint",
} satisfies { [K in MessageKind]: MessageKey<K> };
