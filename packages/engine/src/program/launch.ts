import type { Event } from "@gec/dsl";
import type { Program } from "@gec/dsl/ir";
import type { Resolution } from "../resolution/core";
import { characterId } from "../state/zones";
import type { Seat } from "../types";
import { advanceProgram } from "./advance";
import { begin } from "./interpreter";

export function launch(
  game: Resolution,
  program: Program,
  seat: Seat,
  targets: Seat[],
  activation: Omit<import("@gec/dsl").ActivationResult, "目标">,
  event?: Event,
) {
  const start = begin(program, characterId(game, seat), {
    source: event?.种类 === "伤害结算前" ? event.来源 : undefined,
    paid: activation.行动点数,
    cards: activation.牌,
    targets: targets.map((t) => characterId(game, t)),
  });
  if (
    (event?.种类 === "结束阶段" || event?.种类 === "进入阶段") &&
    event.角色 !== start.self
  )
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        { kind: "character", name: "阶段角色", value: event.角色 },
      ],
    });
  if (
    event?.种类 === "使用手牌后" &&
    program.时机 === "格挡响应后" &&
    event.响应来源
  )
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        { kind: "character", name: "响应来源", value: event.响应来源 },
      ],
    });
  if (event?.种类 === "牌移动后")
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        { kind: "cards", name: "获得的牌", value: event.牌 },
      ],
    });
  if (event?.种类 === "回复生命点数后")
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        { kind: "number", name: "回复点数", value: event.点数 },
        {
          kind: "number",
          name: "后续回复点数",
          value: Math.max(0, event.点数 - 1),
        },
      ],
    });
  if (event?.种类 === "伤害结算后" && program.时机 === "受到伤害后")
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        {
          kind: "number",
          name: "后续受到点数",
          value: Math.max(0, event.点数 - 1),
        },
      ],
    });
  if (event?.种类 === "伤害结算后" && program.时机 === "造成或受到伤害后")
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        {
          kind: "number",
          name: "造成点数",
          value: event.来源 === start.self ? event.点数 : 0,
        },
        {
          kind: "number",
          name: "受到点数",
          value: event.角色 === start.self ? event.点数 : 0,
        },
      ],
    });
  if (event?.种类 === "指定攻击牌目标后")
    return advanceProgram(game, {
      ...start,
      attackCard: event.卡牌,
      locals: [
        ...start.locals,
        { kind: "character", name: "攻击目标", value: event.目标 },
      ],
    });
  if (
    ((program.时机 === "对其他角色造成伤害后" ||
      program.时机 === "存活角色受到伤害后" ||
      program.时机 === "攻击牌造成伤害后" ||
      program.时机 === "对其他存活角色造成伤害后") &&
      event?.种类 === "伤害结算后") ||
    (program.时机 === "任意角色受到伤害前" && event?.种类 === "伤害结算前")
  )
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        { kind: "character", name: "伤害目标", value: event.角色 },
      ],
    });
  advanceProgram(game, start);
}

// 子结算开始前保存父帧。同步移牌只登记后续通知，先完成当前指令序列。
