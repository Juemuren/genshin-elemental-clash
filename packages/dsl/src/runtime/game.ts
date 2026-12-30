import * as z from "zod";
import type {
  EndPhaseEffect,
  Event,
  PhaseName,
  RuleRestriction,
  Zone,
} from "../dsl";
import type { EventMessage, GameMessage } from "./game-message";
import type {
  Allocation,
  BranchChoice,
  DiscardCost,
  DiscardRelay,
  Execution,
  JudgmentWait,
  ResponseWait,
  SelectionWait,
  SplitWait,
  TargetWait,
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
export type Result = "victory" | "defeat" | "draw" | "completed";
export const cardSchema = z.object({
  id: z.number().int(),
  instanceId: z.string().optional(),
  kind: z.string().min(1),
  suit: z.string(),
  rank: z.number().int(),
  placedBy: seatSchema.optional(),
  faceDown: z.boolean().optional(),
});
export type Card = z.infer<typeof cardSchema>;

// faceDown 表示放置朝向，放置者仍可看见牌面。
export type HiddenCard = { id: number; faceDown: true };
export type PreviewCard = Card | HiddenCard;

export function hiddenCard({ id }: Card): HiddenCard {
  return { id, faceDown: true };
}

export function isKnownCard(card: PreviewCard): card is Card {
  // 旧存档用空牌名表示暗牌。
  return "kind" in card && card.kind !== "";
}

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

export type Judgment =
  | { kind: "delayed"; seat: Seat; skill: string; delayed: Card }
  | { kind: "program"; seat: Seat; skill: string; continuation: JudgmentWait };

export type Frame = { activationId?: number } & (
  | ResponseWait
  | DiscardRelay
  | Execution
  | {
      kind: "completeSkill";
      seat: Seat;
      skill: string;
      period: { phase: string; turn: number; round: number };
    }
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
      continuation: Execution;
    }
  | { kind: "attack"; hit: Hit }
  | { kind: "attackResponse"; hit: Hit }
  | { kind: "hit"; hit: Hit }
  | { kind: "defend"; hit: Hit }
  | { kind: "afterAttachment"; hit: Hit }
  | {
      kind: "checkReaction";
      target: Seat;
      source?: Seat;
      previous: string;
      incoming: string;
      direct: boolean;
    }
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
);

export interface DuelWait {
  kind: "duel";
  seats: [Seat, Seat];
  chosen?: { seat: Seat; id: number };
  next: Execution;
  branches: Pick<
    Extract<import("../ir").Instruction, { kind: "duel" }>,
    "赢" | "平" | "输"
  >;
}

export type AnswerHandler =
  | ResponseWait
  | TargetWait
  | { kind: "relayTarget"; relay: DiscardRelay; target: Seat }
  | { kind: "relayChoice"; relay: DiscardRelay; candidates: number[] }
  | SelectionWait
  | DuelWait
  | BranchChoice
  | DiscardCost
  | SplitWait
  | Allocation
  | {
      kind: "skillChoices";
      choices: Decision[];
      pending: Extract<Frame, { kind: "skillTrigger" }>[];
    }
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
  | { kind: "guard"; hit: Hit & { source: Seat } }
  | { kind: "dodge"; hit: Hit }
  | { kind: "rescue"; target: Seat; responder: Seat; source?: Seat }
  | { kind: "modeChoice" }
  | { kind: "replaceEquipment"; card: Card };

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
  activationId?: number;
  activationSkill?: string;
  responseContext?: EventMessage;
  seat: Seat;
  title: GameMessage;
  options: AnswerOptions;
  handler: AnswerHandler;
  preview?: PreviewCard[];
}
const count = z.number().int().nonnegative();
const cardIds = z.array(count);
const useTargets = z.tuple([seatSchema], seatSchema);
const skillAction = z.object({
  kind: z.literal("skill"),
  skill: z.string(),
  cards: cardIds,
  count: count.optional(),
});
export const actionSchema = z.union([
  z.object({ kind: z.literal("draw"), count }),
  z.object({
    kind: z.literal("play"),
    card: count,
    target: seatSchema,
    targets: useTargets.optional(),
    cost: count.optional(),
  }),
  skillAction.extend({
    targets: z.array(seatSchema).optional(),
    当作: z.undefined().optional(),
  }),
  skillAction.extend({ targets: useTargets, 当作: z.string().min(1) }),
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
  preview?: PreviewCard[];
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
      preview: PreviewCard[];
      options: AnswerOptions;
      damageByReduction?: number[];
    };

export interface GameEvent {
  activationId?: number;
  id: number;
  message: EventMessage;
  /** 用于筛选记录，包含未出现在文案中的关联座位。 */
  seats?: Seat[];
  cards?: Card[];
}
export type ExecutionState =
  | {
      readonly result: Result;
      readonly decision?: never;
      readonly stack: readonly [];
    }
  | {
      readonly result?: never;
      readonly decision: Decision;
      readonly stack: readonly Frame[];
    }
  | {
      readonly result?: never;
      readonly decision?: never;
      readonly stack: readonly Frame[];
    };

export type State = Board & ExecutionState;
interface Board {
  reactions?: Record<string, number>;
  fighters: Fighter[];
  generals?: { shown: number }[];
  revealedSeats?: Seat[];
  revealTurn?: number;
  seed: number;
  turn: Seat;
  lastTurn?: Seat;
  turnNumber?: number;
  winningTeam?: string;
  round: number;
  phase: Phase;
  deck: Card[];
  discard: Card[];
  previous?: Card;
  penultimate?: Card;
  used: string[];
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
