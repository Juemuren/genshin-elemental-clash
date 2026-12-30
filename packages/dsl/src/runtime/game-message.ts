import type { Card, Phase, Result, Seat } from "./game";

export interface CharacterRef {
  seat: Seat;
  id: string;
  shown?: number;
}

export type FinishReason = Extract<
  GameMessage,
  {
    kind:
      | "died"
      | "revealed"
      | "surrendered"
      | "truce"
      | "missingObjective"
      | "deckExhausted"
      | "roundLimit";
  }
>;

export type EventMessage =
  | { kind: "revealed"; character: CharacterRef }
  | {
      kind: "convertedResponse";
      character: CharacterRef;
      skill: string;
      materials: Card[];
      face: Card;
    }
  | {
      kind: "convertedUse";
      character: CharacterRef;
      characters: [CharacterRef, ...CharacterRef[]];
      skill: string;
      materials: Card[];
      face: Card;
    }
  | { kind: "playedResponse"; character: CharacterRef; face: Card }
  | {
      kind: "gainedCardsFrom";
      character: CharacterRef;
      opponent: CharacterRef;
      count: number;
    }
  | { kind: "skippedTurn"; character: CharacterRef }
  | { kind: "autoDiscard"; character: CharacterRef; count: number }
  | {
      kind: "duel";
      character: CharacterRef;
      opponent: CharacterRef;
      first: Card;
      second: Card;
    }
  | {
      kind: "judged";
      character: CharacterRef;
      skill: string;
      delayed?: Card;
      face: Card;
    }
  | {
      kind: "played";
      character: CharacterRef;
      characters: [CharacterRef, ...CharacterRef[]];
      face: Card;
    }
  | { kind: "started" }
  | { kind: "discarded"; character: CharacterRef; count: number }
  | { kind: "phase"; character: CharacterRef; phase: Phase }
  | { kind: "finished"; result: Result; reason: FinishReason }
  | { kind: "reshuffled" }
  | { kind: "drew"; character: CharacterRef; count: number }
  | { kind: "healed"; character: CharacterRef; amount: number }
  | { kind: "restored"; character: CharacterRef; amount: number }
  | { kind: "statusCleared"; character: CharacterRef; status: string }
  | { kind: "statusApplied"; character: CharacterRef; status: string }
  | { kind: "died"; character: CharacterRef }
  | { kind: "attached"; character: CharacterRef; element: string }
  | { kind: "reacted"; character: CharacterRef; reaction: string }
  | {
      kind: "damaged";
      character: CharacterRef;
      amount: number;
      damageType: string;
    }
  | { kind: "dying"; character: CharacterRef; status: string }
  | { kind: "dodged"; character: CharacterRef; card: string }
  | { kind: "rescued"; character: CharacterRef; card: string }
  | { kind: "showCards"; character: CharacterRef; materials: Card[] }
  | {
      kind: "pointHpLost";
      character: CharacterRef;
      point: string;
      amount: number;
    }
  | {
      kind: "pointsGained" | "pointsLost";
      character: CharacterRef;
      point: string;
      count: number;
    }
  | {
      kind: "skillCardsGained";
      materials?: Card[];
      character: CharacterRef;
      opponent: CharacterRef;
      skill: string;
      count: number;
    }
  | {
      kind: "skillDraw";
      character: CharacterRef;
      opponent: CharacterRef;
      skill: string;
      count: number;
    }
  | { kind: "discardedCard"; character: CharacterRef; face: Card }
  | {
      kind: "distanceSet";
      skill: string;
      distance: number;
      character: CharacterRef;
    }
  | {
      kind: "placedAbove";
      character: CharacterRef;
      opponent: CharacterRef;
      skill: string;
      materials: Card[];
      pile: string;
    }
  | {
      kind: "placedAboveHidden";
      count: number;
      character: CharacterRef;
      opponent: CharacterRef;
      skill: string;
      pile: string;
    }
  | {
      kind: "skillActivated";
      skill: string;
      character: CharacterRef;
    }
  | { kind: "damagePrevented"; character: CharacterRef; skill: string }
  | {
      kind: "judgmentReplaced";
      character: CharacterRef;
      skill: string;
      face: Card;
    };

export type GameMessage =
  | EventMessage
  | { kind: "surrender" }
  | { kind: "usePoint"; point: string }
  | { kind: "modeOption"; option: string }
  | { kind: "modePrompt"; prompt: string }
  | { kind: "truce" }
  | { kind: "draw"; count: number }
  | { kind: "skipDraw" }
  | { kind: "endPlay" }
  | { kind: "playCard"; face: Card }
  | { kind: "playResponse" }
  | { kind: "auraResponse"; element: string }
  | { kind: "chooseEffectOption" }
  | { kind: "effectOption"; option: string }
  | { kind: "useTrickResponse" }
  | { kind: "playCardAtTarget"; face: Card; character: string }
  | { kind: "confirmDiscard" }
  | { kind: "selectCards"; skill?: string; card?: string }
  | { kind: "confirmCardSelection" }
  | { kind: "illegalAction" }
  | { kind: "surrendered"; character: CharacterRef }
  | { kind: "pass" }
  | { kind: "roundLimit" }
  | { kind: "missingObjective" }
  | { kind: "deckExhausted" }
  | { kind: "dodgePrompt" }
  | { kind: "guardPrompt"; amount: number }
  | { kind: "rescuePrompt"; character: string }
  | { kind: "card"; face: Card }
  | { kind: "skillApOption"; skill: string; count: number }
  | { kind: "skillCardCount"; skill: string; count: number }
  | { kind: "skillTargetOption"; skill: string; characters: string[] }
  | { kind: "confirmOrder" }
  | { kind: "skill"; skill: string }
  | { kind: "deckOrderPrompt"; skill: string }
  | { kind: "orderCards"; skill: string; count: number }
  | { kind: "chooseSkillTarget"; skill: string }
  | { kind: "targetOption"; characters: string[] }
  | { kind: "deckSplit"; top: number; bottom: number }
  | { kind: "replaceJudgmentPrompt"; skill: string };
