import type * as z from "zod";
import type {
  CardTemplate,
  CharacterTemplate,
  PointTemplate,
  SkillTemplate,
  StatusTemplate,
} from "../../data/dsl";
import type { 初始局面, 已分配座位, 模式定义 } from "../../data/types/modes";
import type { 关卡定义 } from "../../data/types/stories";
import type { Resolution } from "./core";
import type {
  Answer,
  Card,
  EffectFrame,
  Hit,
  Offer,
  Result,
  Seat,
  SkillAction,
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
}

export type SkillRule = { pointCost?: string } & (
  | (CallbackSkill & { program?: never })
  | ({ program: Extract<SkillTemplate, { 时机: unknown }> } & {
      [K in keyof CallbackSkill]?: never;
    })
);

export function isLocked(skill: SkillRule | undefined) {
  return (skill?.program ?? skill?.template)?.类型 === "锁定技";
}
export interface StatusRule {
  block?: readonly ("cards" | "skills" | "defense" | "damage" | "attachment")[];
  clearOnElement?: readonly string[] | "any";
  clearOnDamage?: number;
  clearOnDying?: boolean;
  boostDamage?: number;
  beforeTurn?: StatusTemplate["回合开始前解除"];
  afterTurn?: StatusTemplate["任意回合结束后解除"];
  afterUse?: StatusTemplate["回合外用牌后"];
  afterElementalDamage?: StatusTemplate["受到元素伤害后"];
}
export interface GeneralPair {
  faction: string;
  main: Pick<CharacterRule, "skills" | "element">;
  second: Pick<CharacterRule, "skills" | "element">;
  bonus: Readonly<Record<string, number>>;
}
export interface TeamRules {
  teams: readonly string[];
  roles: readonly string[];
  seats: readonly 已分配座位[];
  end: 模式定义["结束"];
  play: 模式定义["进行"];
  generals?: {
    pairs: readonly GeneralPair[];
    limit: number;
    revealOrder?: readonly number[];
  };
  story?: 关卡定义;
  initial?: 初始局面;
}
export interface Mode {
  team?: TeamRules;
  roundLimit?: number;
  concealResponses?: boolean;
  initialize?: (game: Resolution) => void;
  optionalLocked?: boolean;
  initialHand: readonly number[];
  defeat?: readonly Result[];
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

export type PointRule = Readonly<PointTemplate>;

export interface Rulebook {
  rescueStatus: string;
  points: Readonly<Record<string, PointRule>>;
  cards: Readonly<Record<string, CardRule>>;
  characters: Readonly<Record<string, CharacterRule>>;
  skills: Readonly<Record<string, SkillRule>>;
  statuses: Readonly<Record<string, StatusRule>>;
  effects: Readonly<Record<string, { run: EffectRunner }>>;
  reactions: import("../../data/language/elements").Reactions;
  makeDeck: () => Card[];
  mode: Mode;
}
