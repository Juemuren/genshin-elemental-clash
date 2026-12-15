import { 元素 } from "../../data/domain";
import type { ElementName, ReactionTemplate } from "../../data/dsl";
import { elementCodes } from "../../data/encoding";
import type { ReactionElement } from "../../data/schemas/reactions";
import { pointTemplates } from "../../data/templates/points";
import { reactionTemplates } from "../../data/templates/reactions";
import { statusTemplates } from "../../data/templates/statuses";
import type { Resolution } from "../engine/core";
import type { ReactionRule } from "../engine/rules";
import type { Seat } from "../engine/types";

export const elements = Object.values(elementCodes);
export type Element = (typeof elements)[number];

export function elementalDamage(
  game: Resolution,
  target: Seat,
  amount: number,
  element: string,
) {
  game.state.stack.push({
    kind: "hit",
    hit: { target, amount, element, noAura: true },
  });
}

function neighbors(game: Resolution, seat: Seat) {
  // 结算栈后进先出，按逆序入栈才能按座次结算。
  return game
    .seatsFrom(seat)
    .filter(
      (target) =>
        target !== seat &&
        !game.state.fighters[target].dead &&
        game.distance(seat, target) === 1,
    )
    .reverse();
}

function loadEffect(
  template: ReactionTemplate,
  pair: [ElementName, ElementName],
): NonNullable<ReactionRule["resolve"]> {
  const effect = template.效果;
  function elementOf(value: ReactionElement) {
    if (value === "新附着元素")
      return (_previous: string, incoming: string) => incoming;
    if (value === "原附着元素") return (previous: string) => previous;
    if (typeof value === "string") return () => elementCodes[value];
    if (!pair.includes(value.除去))
      throw new Error(`${template.名称}的元素组合不包含${value.除去}`);
    const other = pair[0] === value.除去 ? pair[1] : pair[0];
    return () => elementCodes[other];
  }
  if ("伤害" in effect) {
    const element = elementOf(effect.伤害.元素);
    return (game, target, previous, incoming) => {
      const targets = effect.范围 ? neighbors(game, target) : [target];
      for (const seat of targets)
        elementalDamage(
          game,
          seat,
          effect.伤害.点数,
          element(previous, incoming),
        );
    };
  }
  if ("附着元素" in effect) {
    const element = elementOf(effect.附着元素);
    return (game, target, previous, incoming) => {
      for (const seat of neighbors(game, target))
        game.state.stack.push({
          kind: "attach",
          target: seat,
          element: element(previous, incoming),
        });
    };
  }
  if ("进入状态" in effect) {
    const status = statusTemplates[effect.进入状态];
    if (!status || status.进入救援时触发)
      throw new Error(`${template.名称}不能直接进入${effect.进入状态}`);
    const retain = effect.保留元素 && elementOf(effect.保留元素);
    return (game, target, previous, incoming) => {
      if (retain) game.state.fighters[target].aura = retain(previous, incoming);
      game.status(target, status.名称);
    };
  }
  if ("获得积分" in effect) {
    const { 名称, 数量 } = effect.获得积分;
    if (!Object.hasOwn(pointTemplates, 名称))
      throw new Error(`${template.名称}引用未知积分：${名称}`);
    return (game, target) => game.changePoints(target, 名称, 数量);
  }
  return (game, target) => {
    const fighter = game.state.fighters[target];
    for (const item of effect.失去全部) {
      switch (item) {
        case "SP":
          fighter.sp = 0;
          break;
        case "AP":
          fighter.ap = 0;
          break;
        case "装备":
          game.discardEquipment(target);
          break;
        case "手牌":
          game.remove(
            target,
            fighter.hand.map((card) => card.id),
          );
          break;
      }
    }
  };
}

function pairKey(a: string, b: string) {
  return [a, b].sort().join("+");
}

export function loadReactions(templates: Iterable<ReactionTemplate>) {
  const rules = new Map<string, ReactionRule>();
  for (const template of templates) {
    const bonus: Record<string, number> = {};
    for (const name of 元素) {
      const amount = template.增伤?.[name];
      if (amount === undefined) continue;
      if (!template.元素组合.some((pair) => pair.includes(name)))
        throw new Error(`${template.名称}的增伤元素${name}不在元素组合中`);
      bonus[elementCodes[name]] = amount;
    }
    for (const pair of template.元素组合) {
      const key = pairKey(elementCodes[pair[0]], elementCodes[pair[1]]);
      const conflict = rules.get(key);
      if (conflict)
        throw new Error(
          `元素组合重复：${pair.join("+")}（${conflict.name}、${template.名称}）`,
        );
      rules.set(key, {
        name: template.名称,
        bonus,
        resolve: loadEffect(template, pair),
      });
    }
  }
  return (previous: string, incoming: string) =>
    rules.get(pairKey(previous, incoming));
}

export const reactionRule = loadReactions(Object.values(reactionTemplates));
export const reactionFor = (previous: Element, incoming: Element) =>
  reactionRule(previous, incoming)?.name;
