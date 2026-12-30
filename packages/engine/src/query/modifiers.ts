import type { Event } from "@gec/dsl";
import { elementCodes } from "@gec/dsl/encoding";
import type { GameQuery } from "../resolution/core";
import { requireSkillRule } from "../rules/rules";
import { characterId, scoped, seatOf } from "../state/zones";
import type { Hit } from "../types";
import { fighterAt, type Seat } from "../types";
import { query } from "./query";
import { seatDistance } from "./range";

export function ruleEffect(
  game: GameQuery,
  seat: Seat,
  skill: string,
  event: Event,
  remote = false,
) {
  const { template: passive, program } = requireSkillRule(game.rules, skill);
  const template = program ?? passive;
  if (
    !template ||
    !("修正" in template) ||
    !template.修正?.some((r) => r.时机 === event.种类)
  )
    return;
  const fighter = fighterAt(game.state.fighters, seat);
  const target =
    event.种类 === "计算增加伤害" || event.种类 === "计算每点伤害消耗护盾"
      ? seatOf(game, event.角色)
      : undefined;
  const source =
    event.种类 === "计算伤害" && event.来源
      ? seatOf(game, event.来源)
      : undefined;
  return query(template.修正, event, {
    livingCount: game.livingCount,
    remote,
    get usedThisTurn() {
      return !!game.state.activations?.some(
        (a) =>
          a.seat === seat && a.skill === skill && a.turn === game.turnNumber,
      );
    },
    placedCount: (pile) =>
      event.种类 === "计算攻击范围" && event.角色
        ? scoped(game, {
            持有者: event.角色,
            名称: pile,
            区域列表: ["角色牌上方"],
          }).filter((c) => c.placedBy === seat).length
        : 0,
    source:
      source === undefined
        ? undefined
        : {
            distance: seatDistance(game, source, seat),
            piles: fighterAt(game.state.fighters, source).piles,
          },
    self: characterId(game, seat),
    piles: fighter.piles,
    ap: fighter.ap,
    hp: fighter.hp,
    available: game.availableCards,
    playDamage: game.state.playDamage?.[seat] ?? 0,
    target:
      target === undefined
        ? undefined
        : {
            hp: fighterAt(game.state.fighters, target).hp,
            limit: game.limit(target, "HP"),
            shield: fighterAt(game.state.fighters, target).sp,
          },
  });
}

export function visionElement(game: GameQuery, seat: Seat) {
  const event = {
    种类: "确定神之眼属性",
    角色: characterId(game, seat),
    生命点数: fighterAt(game.state.fighters, seat).hp,
  } as const;
  for (const skill of game.activeSkillIds(seat)) {
    const modifier = ruleEffect(game, seat, skill, event);
    if (modifier && "元素" in modifier) return elementCodes[modifier.元素];
  }
  return (
    fighterAt(game.state.fighters, seat).element ?? game.character(seat).element
  );
}

export function modifiedDamageElement(
  game: GameQuery,
  source: Seat,
  target: Seat,
  element?: string,
) {
  const event = {
    种类: "确定伤害元素",
    角色: characterId(game, source),
    目标: characterId(game, target),
  } as const;
  for (const skill of game.activeSkillIds(source)) {
    const modifier = ruleEffect(game, source, skill, event);
    if (modifier && "元素" in modifier) return elementCodes[modifier.元素];
  }
  return element;
}

export function adjustedDamage(game: GameQuery, hit: Hit, amount: number) {
  const { adjustment, override, sources } = game.modifiers(hit.target, {
    种类: "计算伤害",
    角色: characterId(game, hit.target),
    来源: hit.source === undefined ? undefined : characterId(game, hit.source),
    点数: amount,
  });
  return { amount: Math.max(0, override ?? amount + adjustment), sources };
}
