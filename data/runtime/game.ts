import * as z from "zod";
import type { Event, PhaseName } from "../dsl";
import type { GameMessage } from "./game-message";

export const seatSchema = z.int().nonnegative();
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
  instanceId: z.string().optional(),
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
  instanceId?: string;
  element?: string;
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
  result: z.string().optional(),
  delayed: cardSchema.optional(),
  dslRun: z.custom<DslRun>().optional(),
  skill: z.string(),
});
export type Judgment = z.infer<typeof judgmentSchema>;

export interface DslRun {
  kind: "dslRun";
  seat: Seat;
  skill: string;
  event?: Event;
  targets: Seat[];
  selected: number[];
  count?: number;
  activation?: { 牌: string[]; 行动点数: number };
  period: { phase: string; turn: number; round: number };
  declined?: boolean;
  results: Serializable[];
}

export type Frame =
  | DslRun
  | { kind: "attack"; hit: Hit }
  | { kind: "hit"; hit: Hit }
  | { kind: "defend"; hit: Hit }
  | { kind: "afterAttachment"; hit: Hit }
  | { kind: "applyAttachment"; hit: Hit; element: string; direct: boolean }
  | { kind: "applyHit"; hit: Hit }
  | { kind: "reaction"; target: Seat; previous: string; incoming: string }
  | { kind: "attach"; target: Seat; element: string }
  | { kind: "rescue"; target: Seat; responder: Seat; source?: Seat }
  | { kind: "judge"; judgment: Judgment; remaining: number }
  | { kind: "judgeResult"; judgment: Judgment; card: Card }
  | { kind: "skillTrigger"; seat: Seat; skill: string; event: Event }
  | { kind: "delayed"; seat: Seat; card: Card }
  | { kind: "dying"; seat: Seat }
  | { kind: "nextTurn" }
  | { kind: "advance" }
  | EffectFrame;

export type AnswerHandler =
  | { kind: "dslDecision"; run: DslRun }
  | { kind: "dslSkill"; skill: string; event: Event; targets: Seat[] }
  | { kind: "guard"; hit: Hit }
  | { kind: "dodge"; hit: Hit }
  | { kind: "rescue"; target: Seat; responder: Seat; source?: Seat }
  | { kind: "modeChoice" }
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
  previewInDeck?: boolean;
  heldJudgment?: Card;
}
const count = z.number().int().nonnegative();
const cardIds = z.array(count);
export const actionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("draw"), count }),
  z.object({
    kind: z.literal("play"),
    card: count,
    target: seatSchema,
    targets: z.array(seatSchema).optional(),
    cost: count.optional(),
  }),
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
  z.object({ kind: z.literal("mode"), option: z.string() }),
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
  fighters: Fighter[];
  generals?: { shown: number; life: number; action: number }[];
  revealedSeats?: Seat[];
  revealTurn?: number;
  seed: number;
  turn: Seat;
  lastTurn?: Seat;
  turnNumber?: number;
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
  distances?: Record<string, number>;
  skippedPhases?: Partial<Record<Seat, PhaseName[]>>;
  activations?: {
    seat: Seat;
    skill: string;
    phase: string;
    turn: number;
    round: number;
  }[];
}
