import type { Card, Phase, Result } from "./game";

export type GameMessage =
  | { kind: "surrender" }
  | { kind: "usePoint"; point: string }
  | { kind: "modeOption"; option: string }
  | { kind: "modePrompt"; prompt: string }
  | { kind: "revealed"; character: string }
  | { kind: "truce" }
  | { kind: "draw"; count: number }
  | { kind: "skipDraw" }
  | { kind: "endPlay" }
  | { kind: "playCard"; face: Card }
  | { kind: "playResponse" }
  | { kind: "auraResponse"; element: string }
  | {
      kind: "convertedResponse";
      character: string;
      skill: string;
      materials: Card[];
      face: Card;
    }
  | {
      kind: "convertedUse";
      character: string;
      characters: [string, ...string[]];
      skill: string;
      materials: Card[];
      face: Card;
    }
  | { kind: "playedResponse"; character: string; face: Card }
  | { kind: "chooseEffectOption" }
  | { kind: "effectOption"; option: string }
  | { kind: "useTrickResponse" }
  | { kind: "playCardAtTarget"; face: Card; character: string }
  | { kind: "confirmDiscard" }
  | { kind: "selectCards"; skill?: string; card?: string }
  | { kind: "confirmCardSelection" }
  | {
      kind: "gainedCardsFrom";
      character: string;
      opponent: string;
      count: number;
    }
  | { kind: "skippedTurn"; character: string }
  | { kind: "autoDiscard"; character: string; count: number }
  | {
      kind: "duel";
      character: string;
      opponent: string;
      first: number;
      second: number;
    }
  | {
      kind: "judged";
      character: string;
      skill: string;
      delayed?: Card;
      face: Card;
    }
  | {
      kind: "played";
      character: string;
      characters: [string, ...string[]];
      face: Card;
    }
  | { kind: "started" }
  | { kind: "illegalAction" }
  | { kind: "surrendered"; character: string }
  | { kind: "discarded"; character: string; count: number }
  | { kind: "pass" }
  | { kind: "phase"; character: string; phase: Phase }
  | { kind: "finished"; result: Result; reason: GameMessage }
  | { kind: "roundLimit" }
  | { kind: "missingObjective" }
  | { kind: "deckExhausted" }
  | { kind: "reshuffled" }
  | { kind: "drew"; character: string; count: number }
  | { kind: "healed"; character: string; amount: number }
  | { kind: "restored"; character: string; amount: number }
  | { kind: "statusCleared"; character: string; status: string }
  | { kind: "statusApplied"; character: string; status: string }
  | { kind: "died"; character: string }
  | { kind: "dodgePrompt" }
  | { kind: "attached"; character: string; element: string }
  | { kind: "reacted"; character: string; reaction: string }
  | { kind: "guardPrompt"; amount: number }
  | { kind: "damaged"; character: string; amount: number; damageType: string }
  | { kind: "dying"; character: string; status: string }
  | { kind: "rescuePrompt"; character: string }
  | { kind: "dodged"; character: string; card: string }
  | { kind: "rescued"; character: string; card: string }
  | { kind: "showCards"; character: string; materials: Card[] }
  | { kind: "card"; face: Card }
  | { kind: "pointHpLost"; character: string; point: string; amount: number }
  | {
      kind: "pointsGained" | "pointsLost";
      character: string;
      point: string;
      count: number;
    }
  | {
      kind: "skillCardsGained";
      character: string;
      opponent: string;
      skill: string;
      count: number;
    }
  | { kind: "skillApOption"; skill: string; count: number }
  | { kind: "skillCardCount"; skill: string; count: number }
  | { kind: "skillTargetOption"; skill: string; characters: string[] }
  | { kind: "confirmOrder" }
  | {
      kind: "skillDraw";
      character: string;
      opponent: string;
      skill: string;
      count: number;
    }
  | { kind: "skill"; skill: string }
  | { kind: "discardedCard"; character: string; face: Card }
  | { kind: "distanceSet"; skill: string; distance: number; character: string }
  | {
      kind: "placedAbove";
      character: string;
      opponent: string;
      skill: string;
      materials: Card[];
      pile: string;
    }
  | {
      kind: "placedAboveHidden";
      count: number;
      character: string;
      opponent: string;
      skill: string;
      pile: string;
    }
  | {
      kind: "skillActivated";
      skill: string;
      character: string;
    }
  | { kind: "deckOrderPrompt"; skill: string }
  | { kind: "orderCards"; skill: string; count: number }
  | { kind: "chooseSkillTarget"; skill: string }
  | { kind: "targetOption"; characters: string[] }
  | { kind: "deckSplit"; top: number; bottom: number }
  | { kind: "damagePrevented"; character: string; skill: string }
  | { kind: "judgmentReplaced"; character: string; skill: string; face: Card }
  | { kind: "replaceJudgmentPrompt"; skill: string };
