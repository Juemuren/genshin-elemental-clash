import {
  type CardTemplate,
  type Context,
  type Event,
  type PhaseName,
  type QueryScope,
  type Scope,
  type Target,
  点数,
} from "@gec/dsl";
import { elementName, suitCodes } from "@gec/dsl/encoding";
import { canAct } from "../actions/targets";
import { visionElement } from "../query/modifiers";
import { attackRange, seatDistance } from "../query/range";
import type { GameQuery } from "../resolution/core";
import { requireCardRule } from "../rules/rules";
import {
  cardId,
  characterId,
  locate,
  locations,
  scoped,
  seatOf,
} from "../state/zones";
import type { Card, Hit, Phase, Seat } from "../types";
import { fighterAt } from "../types";

export const phases: Record<Phase, PhaseName> = {
  prepare: "准备阶段",
  start: "开始阶段",
  judgment: "判定阶段",
  draw: "摸牌阶段",
  play: "出牌阶段",
  discard: "弃牌阶段",
  end: "结束阶段",
};
const actionEvent: Event = { 种类: "选择行动" };
export function accepts(
  rule: NonNullable<import("@gec/dsl/language/cards").CardRequirement["每张"]>,
  face: ReturnType<Context["获取卡牌信息"]>,
): boolean {
  if ("名称" in rule) return face.名称 === rule.名称;
  if ("子类型" in rule) return face.子类型 === rule.子类型;
  if ("花色" in rule) return face.花色 === rule.花色;
  if ("花色属于" in rule) return rule.花色属于.includes(face.花色);
  if ("点数" in rule) return rule.点数 === face.点数;
  if ("放置者" in rule) return rule.放置者 === face.放置者;
  if ("类型不属于" in rule) return !rule.类型不属于.includes(face.类型 ?? null);
  return rule satisfies never;
}

export function cardGroups<T>(
  cards: readonly T[],
  info: (card: T) => ReturnType<Context["获取卡牌信息"]>,
  requirement: import("@gec/dsl").CardRequirement | undefined,
) {
  if (!requirement) return [{ key: undefined, cards }];
  const { 每张, 同组 } = requirement;
  const groups = new Map<string | undefined, T[]>();
  for (const card of cards) {
    const face = info(card);
    if (每张 && !accepts(每张, face)) continue;
    const key = 同组 ? face[同组] : undefined;
    const group = groups.get(key) ?? [];
    group.push(card);
    groups.set(key, group);
  }
  return Array.from(groups, ([key, cards]) => ({ key, cards }));
}

export function readContext(
  game: GameQuery,
  seat: Seat,
  event: Event = actionEvent,
  card?: Card,
  skill?: string,
): Context {
  const { state } = game;
  const self = characterId(game, seat);
  function query(范围: Scope): string[];
  function query(范围: QueryScope, 选项: { 仅计数: true }): number;
  function query(范围: QueryScope, 选项?: { 仅计数: true }): string[] | number {
    if ("持有者" in 范围) {
      const cards = scoped(game, 范围);
      return 选项?.仅计数 ? cards.length : cards.map(cardId);
    }
    return locations(game)
      .filter(
        (entry) =>
          !("seat" in entry) &&
          范围.区域列表.some((区域) => 区域 === entry.name),
      )
      .reduce((数量, { cards }) => 数量 + cards.length, 0);
  }
  return {
    自己: characterId(game, seat),
    当前卡牌: card && cardId(card),
    当前技能: skill,
    当前角色: characterId(game, state.turn),
    当前阶段: { 名称: phases[state.phase], 标识: game.phaseId },
    当前回合: game.turnNumber,
    当前轮: state.round,
    事件: event,
    查询牌: query,
    检查打出权限: (id) => game.canUseCards(seatOf(game, id)),
    存活角色: game
      .seatsFrom()
      .filter((target) => !fighterAt(state.fighters, target).dead)
      .map((target) => characterId(game, target)),
    查询距离: (from, to) =>
      seatDistance(
        game,
        seatOf(game, from),
        seatOf(game, to),
        from === self ? card : undefined,
      ),
    检查攻击范围: (from, to) =>
      seatDistance(
        game,
        seatOf(game, from),
        seatOf(game, to),
        from === self ? card : undefined,
      ) <=
      attackRange(game, seatOf(game, from), from === self ? card : undefined),
    查询技能发动次数: (who, skill, period) =>
      (state.activations ?? []).filter((entry) => {
        if (entry.seat !== seatOf(game, who) || entry.skill !== skill)
          return false;
        if (!period) return true;
        if ("阶段" in period) {
          return entry.phase === period.阶段;
        }
        if ("回合" in period) {
          return entry.turn === period.回合;
        }
        return entry.round === period.轮;
      }).length,
    查询技能发动选牌: (who, skill, turn) =>
      (state.activations ?? [])
        .filter(
          (entry) =>
            entry.seat === seatOf(game, who) &&
            entry.skill === skill &&
            entry.turn === turn,
        )
        .flatMap((entry) => entry.cards ?? []),
    获取卡牌信息: (id) => {
      const face =
        [card, state.previous, state.penultimate].find(
          (candidate) => candidate && cardId(candidate) === id,
        ) ??
        locate(game, id)?.cards.find((card) => cardId(card) === id) ??
        state.stack
          .flatMap((frame) =>
            frame.kind === "judgeResult" ? [frame.card] : [],
          )
          .find((card) => cardId(card) === id);
      const suit = (Object.keys(suitCodes) as (keyof typeof suitCodes)[]).find(
        (suit) => suitCodes[suit] === face?.suit,
      );
      const rank = face && 点数[face.rank - 1];
      if (!face || !rank || !suit) throw new Error(`未知卡牌实例：${id}`);
      return {
        名称: face.kind,
        类型: game.rules.cards[face.kind]?.template?.类型,
        放置者:
          face.placedBy === undefined
            ? undefined
            : characterId(game, face.placedBy),
        子类型: game.rules.cards[face.kind]?.template?.子类型,
        花色: suit,
        点数: rank,
        颜色: suit === "红桃" || suit === "方片" ? "红色" : "黑色",
      };
    },
    获取角色信息: (id) => {
      const target = seatOf(game, id);
      const fighter = fighterAt(state.fighters, target);
      return {
        名称: game.character(target).template?.名称 ?? fighter.character,
        生命点数: fighter.hp,
        存活: !fighter.dead,
        生命点数上限: game.limit(target, "HP"),
        行动点数: fighter.ap,
        行动点数上限: game.limit(target, "AP"),
        护盾点数: fighter.sp,
        附着元素: fighter.aura ? elementName(fighter.aura) : undefined,
        状态: [...fighter.statuses],
        积分: { ...fighter.points },
        神之眼属性: elementName(visionElement(game, target)),
      };
    },
    查询出牌阶段伤害: (id) => state.playDamage?.[seatOf(game, id)] ?? 0,
  };
}

export function targetsFor(game: GameQuery, condition: Target) {
  const { 最少, 最多 } = targetBounds(condition);
  if (
    !Number.isSafeInteger(最少) ||
    !Number.isSafeInteger(最多) ||
    最少 < 0 ||
    最多 < 最少
  )
    throw new Error("无效的目标数量");
  return game
    .seatsFrom()
    .filter(
      (seat) =>
        !fighterAt(game.state.fighters, seat).dead &&
        condition.候选.includes(characterId(game, seat)),
    );
}

export function targetBounds({ 数量 }: Target) {
  return typeof 数量 === "number" ? { 最少: 数量, 最多: 数量 } : 数量;
}

export function hasTargets(seats: Seat[]): seats is [Seat, ...Seat[]] {
  return seats[0] !== undefined;
}

export function targetSets(candidates: readonly Seat[], maximum: number) {
  const sets: Seat[][] = [[]];
  for (const target of candidates) {
    sets.push(
      ...sets
        .filter((set) => set.length < maximum)
        .map((set) => [...set, target]),
    );
  }
  return sets;
}

type PlayableCard = Extract<CardTemplate, { 费用: number | "x" }>;
export function cardRestricted(
  game: GameQuery,
  seat: Seat,
  name: string,
  type: "使用" | "打出",
) {
  return (
    game.state.restrictions?.some(
      (entry) =>
        entry.操作 === (type === "使用" ? "使用手牌" : "打出手牌") &&
        entry.角色 === characterId(game, seat) &&
        entry.牌名 === name,
    ) ?? false
  );
}

export function cardAction<T extends "使用" | "打出">(
  game: GameQuery,
  seat: Seat,
  card: Card,
  type: T,
  event: Event = actionEvent,
): PlayableCard[T] {
  const template = requireCardRule(game.rules, card.kind).template;
  if (!template || !("费用" in template)) return undefined;
  const action = template[type];
  if (cardRestricted(game, seat, card.kind, type)) return undefined;
  return action && canAct(action.触发, readContext(game, seat, event, card))
    ? action
    : undefined;
}

export function guardEvent(game: GameQuery, hit: Hit): Event | undefined {
  return hit.source === undefined
    ? undefined
    : {
        种类: "受到有来源伤害后",
        角色: characterId(game, hit.target),
        来源: characterId(game, hit.source),
      };
}
export function dodgeEvent(game: GameQuery, hit: Hit): Event {
  return {
    种类: "成为攻击牌目标后",
    角色: characterId(game, hit.target),
    来源: hit.source === undefined ? undefined : characterId(game, hit.source),
  };
}
export function rescueEvent(game: GameQuery, target: Seat): Event {
  return {
    种类: "进入状态",
    角色: characterId(game, target),
    状态: game.rules.rescueStatus,
  };
}
