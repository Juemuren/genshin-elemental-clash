import type { Event } from "@gec/dsl";
import { listens } from "../program/activation";
import { readContext } from "../program/dsl";
import { isLocked, requireSkillRule } from "../rules/rules";
import { characterId } from "../state/zones";
import type { Seat } from "../types";
import type { GameQuery, Resolution } from "./core";

export function responseAt(
  game: GameQuery,
  seat: Seat,
  id: string,
  event: Event,
) {
  const rule = requireSkillRule(game.rules, id);
  const template = rule.program ?? rule.template;
  if (!template || !("响应" in template)) return;
  const self = characterId(game, seat);
  return template.响应?.find(({ 时机, 本回合已发动 }) => {
    if (
      本回合已发动 &&
      !game.state.activations?.some(
        (a) => a.seat === seat && a.skill === id && a.turn === game.turnNumber,
      )
    )
      return false;
    if (时机 === "任意角色指定攻击目标后")
      return event.种类 === "指定攻击牌目标后";
    if (时机 === "任意角色进入开始阶段")
      return event.种类 === "进入阶段" && event.阶段 === "开始阶段";
    if (时机 === "其他角色使用手牌后")
      return event.种类 === "使用手牌后" && event.角色 !== self;
    if (时机 === "攻击牌指定目标后")
      return event.种类 === "指定攻击牌目标后" && event.来源 === self;
    if (!("角色" in event)) return false;
    if (typeof 时机 === "object" && 时机.事件 === "失去积分")
      return (
        event.种类 === "失去积分" &&
        event.角色 === self &&
        event.名称 === 时机.名称 &&
        game.state.activations?.some(
          (a) => a.seat === seat && a.skill === 时机.曾发动,
        )
      );
    if (时机 === "使用攻击牌后")
      return (
        event.种类 === "使用手牌后" &&
        event.角色 === self &&
        readContext(game, seat, event).获取卡牌信息(event.卡牌).子类型 ===
          "攻击牌"
      );
    if (时机 === "其他角色进入结束阶段")
      return (
        event.种类 === "进入阶段" &&
        event.阶段 === "结束阶段" &&
        event.角色 !== self
      );
    if (typeof 时机 === "object" && 时机.事件 === "牌移动后") {
      if (
        event.种类 !== "牌移动后" ||
        event.区域 !== "角色牌上方" ||
        event.名称 !== 时机.名称
      )
        return false;
      if (时机.范围 === "自己") return event.角色 === self;
      const c = readContext(game, seat, event);
      return event.牌.some((id) => c.获取卡牌信息(id).放置者 === self);
    }
    if (event.角色 !== self) return false;
    if (typeof 时机 !== "string")
      return (
        (event.种类 === "附着元素前" || event.种类 === "伤害结算前") &&
        event.种类 === 时机.事件 &&
        event.元素 === 时机.元素
      );
    switch (时机) {
      case "装备后":
      case "失去装备":
        return event.种类 === 时机;
      case "进入开始阶段":
        return listens(时机, event);
      case "受到有来源伤害前":
        return event.种类 === "伤害结算前" && !!event.来源;
      default:
        return 时机 satisfies never;
    }
  });
}
export function queueSkillTriggers(
  game: Resolution,
  event: Event,
  seats: readonly Seat[],
) {
  // 同一批帧共享入栈前的深度，JSON 往返后仍能识别批次。
  const batch = game.state.stack.length;
  const matching = seats.flatMap((seat) =>
    game.skillIds(seat).flatMap((skill) => {
      const program = requireSkillRule(game.rules, skill).program;
      if (program)
        return listens(program.时机, event) ||
          responseAt(game, seat, skill, event)
          ? [{ kind: "skillTrigger" as const, batch, seat, skill, event }]
          : [];
      if (responseAt(game, seat, skill, event))
        return [{ kind: "skillTrigger" as const, batch, seat, skill, event }];
      return [];
    }),
  );
  const mandatory = matching.filter((frame) =>
    isLocked(requireSkillRule(game.rules, frame.skill)),
  );
  const optional = matching.filter(
    (frame) => !isLocked(requireSkillRule(game.rules, frame.skill)),
  );
  game.push(...optional.reverse(), ...mandatory.reverse());
}
