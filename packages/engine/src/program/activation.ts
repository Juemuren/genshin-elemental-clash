import {
  type Activation,
  type Context,
  type Event,
  本回合发动次数,
  本阶段发动次数,
} from "@gec/dsl";
import type { Numeric, Predicate, Program } from "@gec/dsl/ir";
import { selectTargets } from "../actions/targets";
import { evaluate } from "./interpreter";
export function listens(timing: Program["时机"], event: Event) {
  switch (timing) {
    case "获得手牌后":
    case "摸牌阶段外获得牌后":
      return event.种类 === "牌移动后" && event.区域 === "手牌区";
    case "进入濒死后":
      return event.种类 === "进入状态" && event.状态 === "濒死状态";
    case "附着元素后":
    case "回复生命点数后":
      return event.种类 === timing;
    case "受到伤害后":
    case "造成或受到伤害后":
      return event.种类 === "伤害结算后";
    case "进入出牌阶段":
    case "其它角色进入出牌阶段":
      return event.种类 === "进入阶段" && event.阶段 === "出牌阶段";
    case "其它角色进入开始阶段":
    case "进入开始阶段":
      return event.种类 === "进入阶段" && event.阶段 === "开始阶段";
    case "其它角色结束出牌阶段":
      return event.种类 === "结束阶段" && event.阶段 === "出牌阶段";
    case "其它角色进入结束阶段":
    case "进入结束阶段":
      return event.种类 === "进入阶段" && event.阶段 === "结束阶段";
    case "攻击牌指定目标后":
    case "指定或成为攻击牌目标后":
      return event.种类 === "指定攻击牌目标后";
    case "出牌阶段":
    case "摸牌阶段":
      return event.种类 === "选择行动";
    case "扩散反应后":
      return event.种类 === "发生元素反应后" && event.反应 === "扩散反应";
    case "格挡响应后":
    case "出牌阶段使用手牌后":
      return event.种类 === "使用手牌后";
    case "判定结果生效前":
      return event.种类 === timing;
    case "对其它角色造成伤害后":
    case "存活角色受到伤害后":
    case "对其它存活角色造成伤害后":
      return event.种类 === "伤害结算后";
    case "攻击牌造成伤害后":
    case "受到攻击牌伤害后":
      return event.种类 === "伤害结算后" && event.是攻击牌;
    case "任意角色受到伤害前":
    case "受到伤害前":
    case "受到其它角色伤害前":
    case "受到有来源伤害前":
      return event.种类 === "伤害结算前";
    default:
      return timing satisfies never;
  }
}

export function zoneCount(c: Context, phase?: string) {
  return (owner: "自己" | "阶段角色", pile?: string) => {
    const who = owner === "自己" ? c.自己 : phase;
    if (!who) throw new Error("缺少阶段角色");
    return c.查询牌(
      { 持有者: who, 区域列表: [pile ? "角色牌上方" : "手牌区"], 名称: pile },
      { 仅计数: true },
    );
  };
}
function activationFacts(c: Context) {
  const self = c.获取角色信息(c.自己);
  const phase =
    c.事件.种类 === "进入阶段" || c.事件.种类 === "结束阶段"
      ? c.事件.角色
      : undefined;
  return {
    living: c.存活角色.length,
    hp: self.生命点数,
    lostHp: self.生命点数上限 - self.生命点数,
    phaseAP: phase ? c.获取角色信息(phase).行动点数 : undefined,
    zoneCount: zoneCount(c, phase),
    ap: self.行动点数,
    available: c.查询牌({ 区域列表: ["牌堆", "弃牌堆"] }, { 仅计数: true }),
    playDamage: c.查询出牌阶段伤害(c.自己),
  };
}
function matches(p: Predicate, c: Context, event: Event): boolean {
  switch (p.kind) {
    case "equal":
    case "atLeast": {
      const facts = activationFacts(c);
      const l = evaluate(p.left, facts),
        r = evaluate(p.right, facts);
      return p.kind === "equal" ? l === r : l >= r;
    }
    case "cardName":
      return (
        (event.种类 === "使用手牌后" || event.种类 === "指定攻击牌目标后") &&
        c.获取卡牌信息(event.卡牌).名称 === p.name
      );
    case "exists":
      if (event.种类 !== "使用手牌后") return false;
      return !!event.上一张牌 && matches(p.body, c, event);
    case "equipped":
      return (
        event.种类 === "伤害结算后" &&
        c
          .查询牌({ 持有者: event.角色, 区域列表: ["装备区"] })
          .some((id) => !p.subtype || c.获取卡牌信息(id).子类型 === p.subtype)
      );
    case "movedCount":
      return event.种类 === "牌移动后" && event.牌.length === p.count;
    case "noAura":
      return !c.获取角色信息(c.自己).附着元素;
    case "all":
      return p.terms.every((t) => matches(t, c, event));
    case "any":
      return p.terms.some((term) => matches(term, c, event));
    case "same": {
      if (event.种类 !== "使用手牌后") return false;
      const face = (which: "previous" | "current") => {
        const id = which === "current" ? event.卡牌 : event.上一张牌;
        if (!id) throw new Error("未绑定的历史牌面");
        return c.获取卡牌信息(id)[p.field];
      };
      return face(p.left) === face(p.right);
    }
    default:
      return p satisfies never;
  }
}

export function activationFor(
  program: Program,
  c: Context,
): Activation | undefined {
  const event = c.事件;
  if (!listens(program.时机, event)) return;

  // biome-ignore lint/nursery/useExhaustiveSwitchCases: 只对已订阅且可发动技能的事件检查角色条件。
  switch (event.种类) {
    case "结束阶段":
    case "进入阶段": {
      const other =
        program.时机 === "其它角色结束出牌阶段" ||
        program.时机 === "其它角色进入开始阶段" ||
        program.时机 === "其它角色进入出牌阶段" ||
        program.时机 === "其它角色进入结束阶段";
      if (other === (event.角色 === c.自己)) return;
      break;
    }
    case "牌移动后":
      if (
        event.角色 !== c.自己 ||
        (program.时机 === "摸牌阶段外获得牌后" &&
          c.当前阶段?.名称 === "摸牌阶段")
      )
        return;
      break;
    case "附着元素后":
    case "进入状态":
    case "回复生命点数后":
      if (event.角色 !== c.自己) return;
      break;
    case "指定攻击牌目标后":
      if (
        event.来源 !== c.自己 &&
        (program.时机 === "攻击牌指定目标后" || event.目标 !== c.自己)
      )
        return;
      break;
    case "选择行动":
      if (c.当前角色 !== c.自己 || c.当前阶段?.名称 !== program.时机) return;
      break;
    case "发生元素反应后":
      break;
    case "使用手牌后":
      if (program.时机 === "格挡响应后") {
        if (
          event.角色 !== c.自己 ||
          event.名称 !== "格挡" ||
          !event.响应来源 ||
          ![c.自己, event.响应来源].every(
            (持有者) =>
              c.查询牌({ 持有者, 区域列表: ["手牌区"] }, { 仅计数: true }) > 0,
          )
        )
          return;
        break;
      }
      if (event.角色 !== c.自己 || c.当前阶段?.名称 !== "出牌阶段") return;
      break;
    case "判定结果生效前":
      if (
        program.发动.some(({ input }) => input.kind === "card") &&
        !c.检查打出权限(c.自己)
      )
        return;
      break;
    case "伤害结算后":
      if (program.时机 === "造成或受到伤害后") {
        if (event.来源 !== c.自己 && event.角色 !== c.自己) return;
        break;
      }
      if (program.时机 === "存活角色受到伤害后") {
        if (!c.获取角色信息(event.角色).存活) return;
        break;
      }
      if (program.时机 === "对其它角色造成伤害后") {
        if (event.来源 !== c.自己 || event.角色 === c.自己) return;
        break;
      }
      if (program.时机 === "对其它存活角色造成伤害后") {
        if (
          event.来源 !== c.自己 ||
          event.角色 === c.自己 ||
          !c.获取角色信息(event.角色).存活
        )
          return;
        break;
      }
      if (
        (program.时机 === "攻击牌造成伤害后" ? event.来源 : event.角色) !==
        c.自己
      )
        return;
      break;
    case "伤害结算前":
      if (program.时机 === "任意角色受到伤害前") break;
      if (event.角色 !== c.自己) return;
      if (program.时机 !== "受到伤害前" && !event.来源) return;
      if (program.时机 === "受到其它角色伤害前" && event.来源 === c.自己)
        return;
      break;
    default:
      return;
  }
  if (program.条件 && !matches(program.条件, c, event)) return;
  const limit = program.限制;
  if (
    limit &&
    ("每阶段" in limit
      ? 本阶段发动次数(c) >= limit.每阶段
      : 本回合发动次数(c) >= limit.每回合)
  )
    return;
  const amount = (n: Numeric) =>
    evaluate(
      n,
      activationFacts(c),
      event.种类 === "伤害结算前"
        ? [{ kind: "number", name: "伤害", value: event.点数 }]
        : [],
    );
  const request: Activation = {};
  for (const { input } of program.发动) {
    switch (input.kind) {
      case "characters": {
        const candidates = selectTargets(
          {
            范围: input.pool === "living" ? "存活角色" : "其它角色",
            距离: input.pool === "attackRange" ? "攻击范围内" : input.distance,
            数量: 1,
          },
          c,
        );
        if (input.maximum === "paid") {
          request.行动点数 = {
            最少: input.minimum,
            最多: candidates.候选.length,
          };
          request.目标 = { 候选: candidates.候选, 数量: "支付行动点" };
          break;
        }
        request.目标 = {
          候选: candidates.候选,
          数量: { 最少: input.minimum, 最多: input.maximum },
        };
        break;
      }
      case "character":
        request.目标 = selectTargets(
          {
            自己手牌至少: input.自己手牌至少,
            目标手牌至少: input.目标手牌至少,
            ...(
              {
                others: { 范围: "其它角色", 数量: 1 },
                living: { 范围: "存活角色", 数量: 1 },
                attackRange: { 范围: "其它角色", 距离: "攻击范围内", 数量: 1 },
              } as const
            )[input.pool],
          },
          c,
        );
        break;
      case "cards": {
        let owner: typeof c.自己 | undefined;
        if ("owner" in input.range && input.range.owner.kind === "source") {
          if (event.种类 === "伤害结算前") {
            owner = event.来源;
          } else {
            owner = undefined;
          }
        } else {
          owner = c.自己;
        }
        if (!owner) return;
        const range =
          "zones" in input.range
            ? { 持有者: owner, 区域列表: input.range.zones }
            : {
                持有者: owner,
                区域列表: ["角色牌上方"] as const,
                名称: input.range.pile,
              };
        const maximum = input.maximum
          ? amount(input.maximum)
          : c.查询牌(range, { 仅计数: true });
        if (maximum < input.minimum) return;
        request.牌 = {
          ...range,
          ...(input.同组 ? { 要求: { 同组: input.同组 } } : {}),
          数量:
            input.all ||
            input.exact ||
            (input.maximum?.kind === "literal" && maximum === input.minimum)
              ? maximum
              : { 最少: input.minimum, 最多: maximum },
          ...(input.discard ? { 去向: "弃牌堆" as const } : {}),
        };
        break;
      }
      case "alternative":
        return {
          备选: [
            {
              牌: {
                区域列表: ["手牌区", "装备区"],
                数量: 1,
                去向: "弃牌堆",
                要求: { 每张: { 子类型: input.子类型 } },
              },
            },
            { 行动点数: input.cost },
          ],
        };
      case "paidCard": {
        const suits =
          input.与自己放置的牌同花色 && event.种类 === "伤害结算后"
            ? c
                .查询牌({
                  持有者: event.角色,
                  区域列表: ["角色牌上方"],
                  名称: input.与自己放置的牌同花色,
                })
                .map((id) => c.获取卡牌信息(id))
                .filter((face) => face.放置者 === c.自己)
                .map((face) => face.花色)
            : undefined;
        if (suits && !suits.length) return;
        const previous =
          input.本回合不同类型 && c.当前回合 !== undefined
            ? c
                .查询技能发动选牌(c.自己, program.名称, c.当前回合)
                .map((id) => c.获取卡牌信息(id).类型 ?? null)
            : [];
        request.牌 = {
          区域列表: input.zones,
          ...(input.花色 ? { 要求: { 每张: { 花色: input.花色 } } } : {}),
          ...(suits ? { 要求: { 每张: { 花色属于: suits } } } : {}),
          数量: 1,
          去向: "弃牌堆",
          ...(input.子类型 ? { 要求: { 每张: { 子类型: input.子类型 } } } : {}),
          ...(input.本回合不同类型
            ? { 要求: { 每张: { 类型不属于: previous } } }
            : {}),
        };
        break;
      }
      case "card":
        request.牌 = {
          区域列表: input.zones,
          数量: 1,
          ...(input.suit ? { 要求: { 每张: { 花色: input.suit } } } : {}),
        };
        break;
      case "pay":
        request.行动点数 =
          input.cost === "全部" ? c.获取角色信息(c.自己).行动点数 : input.cost;

        break;
      case "spend":
        request.行动点数 = {
          最少: input.minimum,
          最多: amount(input.maximum),
        };
        break;
      default:
        input satisfies never;
    }
  }
  return request;
}
