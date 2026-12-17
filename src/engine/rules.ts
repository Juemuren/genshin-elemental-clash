import type * as z from "zod";
import type {
  CardTemplate,
  CharacterTemplate,
  SkillTemplate,
} from "../../data/dsl";
import type { Resolution } from "./core";
import type {
  Answer,
  Card,
  EffectFrame,
  Hit,
  Judgment,
  Offer,
  Result,
  Seat,
  SkillAction,
  State,
} from "./types";

type CardTarget = (game: Resolution, seat: Seat, target: Seat) => boolean;

export const cardTargets = {
  self: (_game, seat, target) => seat === target,
  opponentInRange: (game, seat, target) =>
    seat !== target && game.distance(seat, target) <= game.range(seat),
} satisfies Record<string, CardTarget>;

export interface CardRule {
  template?: CardTemplate;
  cost?: number;
  attack?: boolean;
  use?: {
    play?: {
      canTarget: CardTarget;
      resolve: (game: Resolution, seat: Seat, target: Seat) => void;
    };
    duringDamage?: { reduce: number };
  };
  respond?: {
    whenAttacked?: { cancelTarget: true };
    rescue?: { amount: number; selfOnly: boolean };
  };
}

export function isAttack(rule: CardRule) {
  return rule.template ? rule.template.子类型 === "攻击牌" : !!rule.attack;
}

export interface CharacterRule {
  template?: CharacterTemplate;
  hp: number;
  ap: number;
  element: string;
  skills: readonly string[];
}

interface CallbackSkill {
  template?: Exclude<SkillTemplate, { 时机: unknown }>;

  offers?: (game: Resolution, seat: Seat) => Offer[];
  activate?: (game: Resolution, seat: Seat, action: SkillAction) => void;
  onStart?: (game: Resolution, seat: Seat) => void;
  afterPlay?: (game: Resolution, seat: Seat, card: Card) => void;
  beforeDefense?: (game: Resolution, seat: Seat, hit: Hit) => void;
  onDying?: (game: Resolution, seat: Seat) => boolean;
  beforeJudgment?: (
    game: Resolution,
    seat: Seat,
    judgment: Judgment,
    card: Card,
  ) => void;
}

export type SkillRule = { pointCost?: string } & (
  | (CallbackSkill & { program?: never })
  | ({ program: Extract<SkillTemplate, { 时机: unknown }> } & {
      [K in keyof CallbackSkill]?: never;
    })
);

export interface StatusRule {
  block?: readonly ("cards" | "skills" | "defense" | "damage" | "attachment")[];
  clearOnElement?: readonly string[] | "any";
  clearOnDamage?: number;
  clearOnDying?: boolean;
  boostDamage?: number;
  beforeTurn?: (game: Resolution, seat: Seat) => "skip" | "resume" | undefined;
  afterTurn?: (game: Resolution, seat: Seat) => void;
  afterElementalDamage?: (game: Resolution, hit: Hit) => void;
  afterUse?: (game: Resolution, seat: Seat) => void;
}

export interface ReactionRule {
  name: string;
  bonus?: Readonly<Record<string, number>>;
  resolve?: (
    game: Resolution,
    target: Seat,
    previous: string,
    incoming: string,
  ) => void;
}

export interface Mode {
  roundLimit?: number;
  objectiveMet?: (state: State) => boolean;
  onReaction?: (
    game: Resolution,
    source: Seat | undefined,
    target: Seat,
    name: string,
  ) => void;
  /** 保留仅能跳过的响应窗口，避免通过询问时机推断手牌。 */
  concealResponses?: boolean;
  initialize?: (game: Resolution) => void;
  prepare?: (game: Resolution, seat: Seat) => boolean;
  offers?: (game: Resolution, seat: Seat) => Offer[];
  choose?: (game: Resolution, seat: Seat, option: string) => void;
  grantsPointOnReveal?: (
    game: Resolution,
    seat: Seat,
    skill: string,
  ) => boolean;
  revealSkill?: (game: Resolution, seat: Seat, skill: string) => void;
  mandatorySkill?: (game: Resolution, seat: Seat, skill: string) => boolean;
  displayName?: (game: Resolution, seat: Seat) => string;
  initialHand: readonly number[];
  defeat?: readonly Result[];
  outcome?: (game: Resolution, seat: Seat) => Result | undefined;
  onDeath?: (game: Resolution, seat: Seat, source?: Seat) => void;
  nextTurn?: (game: Resolution) => { turn: Seat; round: number } | undefined;
  canSurrender?: (game: Resolution, seat: Seat) => boolean;
  surrenderRound: number;
}

type EffectRunner = (
  game: Resolution,
  frame: EffectFrame,
  answer?: Answer,
) => void;

export function defineEffect<T extends EffectFrame["data"]>(
  id: string,
  schema: z.ZodType<T>,
  resolve: (game: Resolution, seat: Seat, data: T, answer?: Answer) => void,
) {
  return {
    id,
    frame: (seat: Seat, data: T): EffectFrame => ({
      kind: "effect",
      id,
      seat,
      data,
    }),
    run: ((game, frame, answer) => {
      resolve(game, frame.seat, schema.parse(frame.data), answer);
    }) satisfies EffectRunner,
  };
}

export interface PointRule {
  skillType?: SkillTemplate["类型"];
  use?: { cost: number; apply: (game: Resolution, seat: Seat) => void };
  endPhase?: { cost: number; apply: (game: Resolution, seat: Seat) => void };
}

export interface Rulebook {
  rescueStatus: string;
  points: Readonly<Record<string, PointRule>>;
  cards: Readonly<Record<string, CardRule>>;
  characters: Readonly<Record<string, CharacterRule>>;
  skills: Readonly<Record<string, SkillRule>>;
  statuses: Readonly<Record<string, StatusRule>>;
  effects: Readonly<Record<string, { run: EffectRunner }>>;
  reaction: (previous: string, incoming: string) => ReactionRule | undefined;
  makeDeck: () => Card[];
  mode: Mode;
}
