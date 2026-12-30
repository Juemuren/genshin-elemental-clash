import type {
  CardTemplate,
  CharacterTemplate,
  PointTemplate,
  SkillTemplate,
  StatusTemplate,
} from "@gec/dsl";
import type { Instruction } from "@gec/dsl/ir";
import type { Local } from "@gec/dsl/runtime/program";
import type { 初始局面, 已分配座位, 模式定义 } from "@gec/dsl/types/modes";
import type { 关卡定义 } from "@gec/dsl/types/stories";
import type { Card, Result } from "../types";

export interface CardRule {
  template?: CardTemplate;
  cost?: number;
  attack?: boolean;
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

export type SkillRule = { pointCost?: string } & (
  | { program: Extract<SkillTemplate, { 时机: unknown }>; template?: never }
  | { template: Exclude<SkillTemplate, { 时机: unknown }>; program?: never }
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
  continueAfterElimination?: boolean;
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

  optionalLocked?: boolean;
  initialHand: readonly number[];
  defeat?: readonly Result[];
  surrenderRound: number;
}
export type PointRule = Readonly<PointTemplate>;

export interface RequestSite {
  version: string;
  program: string;
  card: boolean;
  op: Extract<Instruction, { kind: "alternate" }>;
  slots: readonly (readonly [string, Local["kind"]])[];
}
export interface Rulebook {
  requests?: Readonly<Record<string, RequestSite>>;
  rescueStatus: string;
  points: Readonly<Record<string, PointRule>>;
  cards: Readonly<Record<string, CardRule>>;
  characters: Readonly<Record<string, CharacterRule>>;
  skills: Readonly<Record<string, SkillRule>>;
  statuses: Readonly<Record<string, StatusRule>>;

  reactions: import("@gec/dsl/language/elements").Reactions;
  deck: readonly Card[];
  mode: Mode;
}

export function requireCardRule(
  rules: Rulebook,
  name: string,
  context = "查询卡牌规则",
) {
  const rule = Object.hasOwn(rules.cards, name) ? rules.cards[name] : undefined;
  if (!rule) throw new Error(`${context}：卡牌未注册「${name}」`);
  return rule;
}

export function requireCharacterRule(rules: Rulebook, name: string) {
  const rule = Object.hasOwn(rules.characters, name)
    ? rules.characters[name]
    : undefined;
  if (!rule) throw new Error(`Unknown character: ${name}`);
  return rule;
}
export function requireSkillRule(rules: Rulebook, name: string) {
  const rule = Object.hasOwn(rules.skills, name)
    ? rules.skills[name]
    : undefined;
  if (!rule) throw new Error(`技能未注册：${name}`);
  return rule;
}
