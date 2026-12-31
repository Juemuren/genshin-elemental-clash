import { actionConstraint } from "@gec/ai";
import type { DecisionRequest } from "@gec/controllers";
import type { Offer } from "@gec/engine/types";
import type { Settings } from "../preferences";
import type { Generation } from "./model";

export const chatStyles = {
  friendly: "友善地与对手交流，遇到精彩操作时真诚称赞。",
  witty: "用轻松的玩笑回应局势变化，可以自嘲，避免嘲讽对手。",
  calm: "语气沉着克制，只在关键转折时简短点评公开局势。",
};

export function chatPrompt(profile: Settings["llmProfile"]) {
  if (!profile.chat) return undefined;
  return profile.chatStyle === "custom"
    ? profile.customChatStyle.trim()
    : chatStyles[profile.chatStyle];
}

export const battleStyles = {
  sport:
    "全力争胜。评估胜利条件、手牌、行动点和对手威胁，优先选择最有利于获胜的合法操作。",
  business:
    "陪玩家打出一场有来有回的对局，最终让玩家获胜。保持合理的攻防节奏，给对方留下能通过判断和操作抓住的机会。避免明显失误、无故跳过和刻意放水，让玩家感到胜利源于自己的策略。",
  offensive:
    "全力进攻，尽快击败对手。尽可能把手牌和行动点用于进攻，无需为防守或后续回合保留资源。",
  defensive: "稳健防守。优先保留应对威胁的资源，保护队友，确认安全后再反击。",
};

export function battlePrompt(profile: Settings["llmProfile"]) {
  return profile.battleStyle === "custom"
    ? profile.customBattleStyle.trim()
    : battleStyles[profile.battleStyle];
}

function example(
  instruction: string,
  offers: Pick<Offer, "action" | "selection">[],
): Generation {
  return {
    prompt: [
      instruction,
      "只返回所选的 action 对象。",
      JSON.stringify({ offers }),
    ].join("\n"),
    schema: actionConstraint(offers),
  };
}

export const examples = {
  draw: example(
    "从 offers 中任选一个摸牌操作。",
    [0, 1, 2].map((count) => ({ action: { kind: "draw", count } })),
  ),
  discard: example("从可选牌中弃两张不同的牌，将编号填入 cards。", [
    {
      action: { kind: "discard", cards: [] },
      selection: { cards: [2, 5, 9], count: 2 },
    },
  ]),
  play: example("从出牌和结束出牌中选择一个操作。", [
    { action: { kind: "play", card: 3, target: 1 } },
    { action: { kind: "end" } },
  ]),
  answer: example("选择一张可选牌响应，或选择 pass 放弃响应。", [
    {
      action: { kind: "answer", option: "confirm", cards: [] },
      selection: { cards: [2, 5], count: 1 },
    },
    { action: { kind: "answer", option: "pass", cards: [] } },
  ]),
} satisfies Record<DecisionRequest["prompt"]["kind"], Generation>;
