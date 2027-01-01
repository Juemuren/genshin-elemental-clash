import { actionConstraint } from "@gec/ai";
import type { DecisionRequest } from "@gec/controllers";
import type { Offer } from "@gec/engine/types";
import { fixed } from "../../locales/resources";
import type { Settings } from "../preferences";
import type { Generation } from "./model";

export const chatStyles = {
  friendly: fixed.ai.chat.friendly,
  witty: fixed.ai.chat.witty,
  calm: fixed.ai.chat.calm,
};

export function chatPrompt(profile: Settings["llmProfile"]) {
  if (!profile.chat) return undefined;
  return profile.chatStyle === "custom"
    ? profile.customChatStyle.trim()
    : chatStyles[profile.chatStyle];
}

export const battleStyles = {
  sport: fixed.ai.battle.sport,
  business: fixed.ai.battle.business,
  offensive: fixed.ai.battle.offensive,
  defensive: fixed.ai.battle.defensive,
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
      fixed.ai.example.output,
      JSON.stringify({ offers }),
    ].join("\n"),
    schema: actionConstraint(offers),
  };
}

export const examples = {
  draw: example(
    fixed.ai.example.draw,
    [0, 1, 2].map((count) => ({ action: { kind: "draw", count } })),
  ),
  discard: example(fixed.ai.example.discard, [
    {
      action: { kind: "discard", cards: [] },
      selection: { cards: [2, 5, 9], count: 2 },
    },
  ]),
  play: example(fixed.ai.example.play, [
    { action: { kind: "play", card: 3, target: 1 } },
    { action: { kind: "end" } },
  ]),
  answer: example(fixed.ai.example.answer, [
    {
      action: { kind: "answer", option: "confirm", cards: [] },
      selection: { cards: [2, 5], count: 1 },
    },
    { action: { kind: "answer", option: "pass", cards: [] } },
  ]),
} satisfies Record<DecisionRequest["prompt"]["kind"], Generation>;
