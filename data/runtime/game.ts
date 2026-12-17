import * as z from "zod";
import type {
  Context,
  DamageResult,
  EndPhaseEffect,
  Event,
  PhaseName,
  RuleRestriction,
  Zone,
} from "../dsl";
import type { GameMessage } from "./game-message";
import type {
  Allocation,
  BranchChoice,
  DiscardCost,
  Execution,
  ResponseWait,
  SelectionWait,
} from "./program";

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
  placedBy: seatSchema.optional(),
  faceDown: z.boolean().optional(),
});
export type Card = z.infer<typeof cardSchema>;
export const hitSchema = z.object({
  target: seatSchema,
  amount: z.number(),
  source: seatSchema.optional(),
  element: z.string().optional(),
  noAura: z.boolean().optional(),
  card: cardSchema.optional(),
  blockedResponses: z.array(z.string()).optional(),
  receipt: z.number().optional(),
});
export type Hit = z.infer<typeof hitSchema>;
export interface Fighter {
  character: string;
  hpLimit?: number;
  apLimit?: number;
  instanceId?: string;
  element?: string;
  hp: number;
  ap: number;
  sp: number;
  hand: Card[];
  piles: Record<string, Card[]>;
  wingSlots?: [number | null, number | null];
  aura?: string;
  statuses: string[];
  points: Record<string, number>;
  dead: boolean;
}

type Serializable = z.infer<ReturnType<typeof z.json>>;
export interface EffectFrame {
  kind: "effect";
  id: string;
  seat: Seat;
  data: Serializable;
}
// 一次可恢复调用只记录普通数据。操作类型同时约束写入、恢复和读取的结果。
export interface DslResults {
  living: string[];
  cards: string[];
  count: number;
  card: ReturnType<Context["获取卡牌信息"]>;
  fighter: ReturnType<Context["获取角色信息"]>;
  distance: number;
  range: boolean;
  activations: number;
  selected: string[];
  playDamage: number;
  targets: Seat[];
  canPlay: boolean;
  responses: string[];
  conversions: { cards: string[]; count: number; virtual: Card }[];
  visibility: { external: boolean; hidden: string[] };
  hidden: string[];
  preview: string[];
  discard: number;
  duel: "平" | "赢" | "输";
  command: null;
  settle: null;
  payment: null;
  answer: { 选项: string; 牌: string[] };
  judgment: string;
  damage: DamageResult;
}

export type DslCheckpoint<K extends keyof DslResults = keyof DslResults> = {
  [P in keyof DslResults]: {
    readonly kind: P;
    readonly key: string;
    readonly value: DslResults[P];
  };
}[K];

export type DslWait = "answer" | "judgment" | "damage";
export interface Continuation<K extends DslWait> {
  readonly kind: K;
  readonly key: string;
  readonly run: DslRun;
}

export const judgmentSchema = z.object({
  seat: seatSchema,
  target: seatSchema,
  result: z.string().optional(),
  delayed: cardSchema.optional(),
  continuation: z.custom<Continuation<"judgment">>().optional(),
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
  automatic?: boolean;
  recorded?: boolean;
  history: DslCheckpoint[];
}

export type Frame =
  | Execution
  | {
      kind: "completeSkill";
      seat: Seat;
      skill: string;
      period: { phase: string; turn: number; round: number };
    }
  | DslRun
  | { kind: "afterPlay"; seat: Seat; card: Card }
  | {
      kind: "trickTargets";
      seat: Seat;
      card: Card;
      targets: Seat[];
      cursor: number;
      event?: Event;
    }
  | {
      kind: "damageReceipt";
      receipt: number;
      continuation: Continuation<"damage">;
    }
  | { kind: "attack"; hit: Hit }
  | { kind: "attackResponse"; hit: Hit }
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
  | {
      kind: "skillTrigger";
      batch?: number;
      seat: Seat;
      skill: string;
      event: Event;
    }
  | { kind: "delayed"; seat: Seat; card: Card }
  | { kind: "dying"; seat: Seat }
  | { kind: "nextTurn" }
  | { kind: "afterTurnStatus"; seat: Seat; status: string }
  | { kind: "advance" }
  | EffectFrame;

export type AnswerHandler =
  | ResponseWait
  | SelectionWait
  | BranchChoice
  | DiscardCost
  | Allocation
  | {
      kind: "skillChoices";
      choices: Decision[];
      pending: Extract<Frame, { kind: "skillTrigger" }>[];
    }
  | { kind: "dslDecision"; continuation: Continuation<"answer"> }
  | { kind: "dslCard"; event: Event }
  | {
      kind: "trickResponse";
      event: Event;
      options: { id: string; card: number; target: Seat }[];
    }
  | {
      kind: "dslSkill";
      skill: string;
      event: Event;
      targets: Seat[];
      targetOptions?: Record<string, Seat[]>;
    }
  | { kind: "guard"; hit: Hit }
  | { kind: "dodge"; hit: Hit }
  | { kind: "rescue"; target: Seat; responder: Seat; source?: Seat }
  | { kind: "modeChoice" }
  | { kind: "replaceEquipment"; card: Card }
  | EffectFrame;

export interface Distribution {
  source:
    | "top"
    | "shown"
    | { zones: readonly Zone[]; owner?: Seat; name?: string };
  lanes: {
    zone: Zone;
    owner?: Seat | "other";
    name?: string;
    order?: "top" | "bottom";
    faceDown?: boolean;
    count: number;
  }[];
  groupBy?: "颜色" | "花色";
}
export interface Selection {
  distribution?: Distribution;
  cards: number[];
  count: number;
}
export interface AnswerOption {
  apChoice?: number;
  id: string;
  activationSkill?: string;
  label: GameMessage;
  selection?: Selection;
  responseCard?: number;
  targets?: Seat[];
}

export type NonEmptyArray<T> = readonly [T, ...T[]];
export type AnswerOptions = NonEmptyArray<AnswerOption>;

export interface Decision {
  activationSkill?: string;
  responseContext?: GameMessage;
  responseSeats?: Seat[];
  seat: Seat;
  title: GameMessage;
  options: AnswerOptions;
  handler: AnswerHandler;
  preview?: Card[];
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
    targets: z.array(seatSchema).optional(),
    当作: z.string().optional(),
  }),
  z.object({ kind: z.literal("answer"), option: z.string(), cards: cardIds }),
  z.object({ kind: z.literal("discard"), cards: cardIds }),
  z.object({ kind: z.literal("end") }),
  z.object({ kind: z.literal("surrender") }),
  z.object({ kind: z.literal("point"), point: z.string() }),
  z.object({ kind: z.literal("mode"), option: z.string() }),
]);
export type Action = z.infer<typeof actionSchema>;
export type Answer = Extract<Action, { kind: "answer" }>;
export type SkillAction = Extract<Action, { kind: "skill" }>;

export interface PreviewZone {
  zone: Zone;
  owner?: Seat;
  name?: string;
  cards: number[];
}
export interface Offer {
  apChoice?: number;
  previewZones?: PreviewZone[];
  activationSkill?: string;
  preview?: Card[];
  prompt?: GameMessage;
  key: string;
  label: GameMessage;
  action: Action;
  responseCard?: number;
  targets?: Seat[];
  selection?: Selection;
}
export type ActionPrompt =
  | { kind: "draw"; skip: { kind: "draw"; count: 0 } }
  | { kind: "play"; end: Extract<Action, { kind: "end" }> }
  | { kind: "discard"; selection: Selection }
  | {
      kind: "answer";
      title: GameMessage;
      activationSkill?: string;
      preview: Card[];
      options: AnswerOptions;
      damageByReduction?: number[];
    };

export interface GameEvent {
  id: number;
  message: GameMessage;
  /** 消息中的角色按出现顺序排列，其他关联座位排在最后。 */
  seats?: Seat[];
  /** 与 seats 一一对应的亮将标记。 */
  shown?: number[];
  cards?: Card[];
}
export interface State {
  reactions?: Record<string, number>;
  fighters: Fighter[];
  generals?: { shown: number }[];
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
  penultimate?: Card;
  used: string[];
  result?: Result;
  nextEvent: number;
  distances?: Record<string, number>;
  restrictions?: RuleRestriction[];
  damageSerial?: number;
  damageDying?: Record<number, boolean>;
  endPhaseEffects?: EndPhaseEffect[];
  playDamage?: Record<number, number>;
  freeCards?: Record<number, number>;
  extraRanges?: Record<number, number>;
  skippedPhases?: Partial<Record<Seat, PhaseName[]>>;
  activations?: {
    seat: Seat;
    skill: string;
    phase: string;
    turn: number;
    round: number;
    cards?: string[];
  }[];
}
