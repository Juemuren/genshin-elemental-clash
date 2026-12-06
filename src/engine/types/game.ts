import * as z from "zod";
import type { GameMessage } from "./game-message";

export const seats = [0, 1] as const;
export const seatSchema = z.literal(seats);
export type Seat = z.infer<typeof seatSchema>;
export type Phase =
  | "prepare"
  | "start"
  | "judgment"
  | "draw"
  | "play"
  | "discard"
  | "end";
export type Result = "victory" | "defeat" | "draw";
export const cardSchema = z.object({
  id: z.number().int(),
  kind: z.string(),
  suit: z.string(),
  rank: z.number().int(),
});
export type Card = z.infer<typeof cardSchema>;
export const hitSchema = z.object({
  target: seatSchema,
  amount: z.number(),
  source: seatSchema.optional(),
  element: z.string().optional(),
  noAura: z.boolean().optional(),
});
export type Hit = z.infer<typeof hitSchema>;
export interface Fighter {
  character: string;
  hp: number;
  ap: number;
  sp: number;
  hand: Card[];
  piles: Record<string, Card[]>;
  aura?: string;
  statuses: string[];
  counters: Record<string, number>;
  limited: number;
  dead: boolean;
}

type Serializable = z.infer<ReturnType<typeof z.json>>;
export interface EffectFrame {
  kind: "effect";
  id: string;
  seat: Seat;
  data: Serializable;
}
export const judgmentSchema = z.object({
  seat: seatSchema,
  target: seatSchema,
  result: z.string(),
  skill: z.string(),
});
export type Judgment = z.infer<typeof judgmentSchema>;

export type Frame =
  | { kind: "attack"; hit: Hit }
  | { kind: "hit"; hit: Hit }
  | { kind: "defend"; hit: Hit }
  | { kind: "applyHit"; hit: Hit }
  | { kind: "reaction"; target: Seat; previous: string; incoming: string }
  | { kind: "attach"; target: Seat; element: string }
  | { kind: "rescue"; target: Seat; responder: Seat }
  | { kind: "judge"; judgment: Judgment; remaining: number }
  | { kind: "judgeResult"; judgment: Judgment; card: Card }
  | { kind: "nextTurn" }
  | { kind: "advance" }
  | EffectFrame;

export type AnswerHandler =
  | { kind: "guard"; hit: Hit }
  | { kind: "dodge"; hit: Hit }
  | { kind: "rescue"; target: Seat; responder: Seat }
  | EffectFrame;

export interface Selection {
  cards: number[];
  count: number;
}
export interface Decision {
  activationSkill?: string;
  seat: Seat;
  title: GameMessage;
  options: {
    id: string;
    label: GameMessage;
    selection?: Selection;
    responseCard?: number;
  }[];
  handler: AnswerHandler;
  preview?: Card[];
  heldJudgment?: Card;
}
const count = z.number().int().nonnegative();
const cardIds = z.array(count);
export const actionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("draw"), count }),
  z.object({ kind: z.literal("play"), card: count, target: seatSchema }),
  z.object({
    kind: z.literal("skill"),
    skill: z.string(),
    cards: cardIds,
    count: count.optional(),
  }),
  z.object({ kind: z.literal("answer"), option: z.string(), cards: cardIds }),
  z.object({ kind: z.literal("discard"), cards: cardIds }),
  z.object({ kind: z.literal("end") }),
  z.object({ kind: z.literal("surrender") }),
]);
export type Action = z.infer<typeof actionSchema>;
export type Answer = Extract<Action, { kind: "answer" }>;
export type SkillAction = Extract<Action, { kind: "skill" }>;

export interface Offer {
  key: string;
  label: GameMessage;
  action: Action;
  responseCard?: number;
  selection?: Selection;
}
export interface GameEvent {
  id: number;
  message: GameMessage;
}
export interface State {
  fighters: [Fighter, Fighter];
  seed: number;
  turn: Seat;
  round: number;
  phase: Phase;
  deck: Card[];
  discard: Card[];
  stack: Frame[];
  decision?: Decision;
  previous?: Card;
  used: string[];
  result?: Result;
  nextEvent: number;
}
