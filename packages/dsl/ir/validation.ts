import type * as z from "zod";
import type {
  Actor,
  AutomaticResponse,
  Input,
  Instruction,
  Predicate,
  Program,
} from "./index";
import type { Numeric } from "./numeric";

export type SlotKind = Input["kind"] | "number";
export function validateProgram(
  p: Program | AutomaticResponse | { 时机: "用牌"; 效果: Instruction },
  ctx: z.RefinementCtx | ((message: string) => never),
  prefix: (string | number)[] = [],
  inspect?: (
    node: Instruction,
    path: readonly (string | number)[],
    slots: ReadonlyMap<string, SlotKind>,
  ) => void,
) {
  let path = prefix;
  const fail = (message: string) => {
    if (typeof ctx === "function") return ctx(`${path.join(".")}：${message}`);
    ctx.addIssue({
      code: "custom",
      path: [...path],
      message: "名称" in p ? `${p.名称}：${message}` : message,
    });
  };
  if (
    "发动" in p &&
    p.类型 === "锁定技" &&
    (p.发动.length || p.时机 === "出牌阶段" || p.时机 === "摸牌阶段")
  )
    fail("锁定技须由事件触发且不能要求玩家支付或选取目标");
  let hasSource =
    p.时机 === "受到有来源伤害前" || p.时机 === "受到其他角色伤害前";
  const beforeDamage = hasSource || p.时机 === "受到伤害前";
  const otherPhase =
    p.时机 === "其他角色进入开始阶段" ||
    p.时机 === "其他角色进入出牌阶段" ||
    p.时机 === "其他角色结束出牌阶段" ||
    p.时机 === "其他角色进入结束阶段";
  const symbols = new Map<string, SlotKind>();
  if (typeof p.时机 === "object" && p.时机.事件 === "失去积分")
    symbols.set("失去数量", "number");
  if ("有牌" in p && p.有牌) {
    symbols.set("区域牌", "cards");
    if (p.有牌.持有者 === "事件角色") symbols.set("持有者", "character");
    if (p.有牌.距离一的其他角色) symbols.set("邻近角色", "characters");
  }
  if (typeof p.时机 === "object" && p.时机.事件 === "牌移动后") {
    symbols.set("区域牌", "cards");
    symbols.set("持有者", "character");
  }
  if (p.时机 === "摸牌阶段外获得牌后") symbols.set("获得的牌", "cards");
  const used = new Set<string>();
  const paid = new Set<string>();
  function requireSymbol(
    id: string,
    type: "character" | "card" | "cards" | "number",
  ) {
    const binding = symbols.get(id);
    if (
      type === "number"
        ? binding !== "pay" && binding !== "spend" && binding !== "number"
        : binding !== type
    )
      fail(`绑定 ${id} 不属于 ${type}`);
  }
  function numeric(n: Numeric): void {
    switch (n.kind) {
      case "phaseAP":
        if (!otherPhase) fail("缺少阶段角色");
        return;
      case "lostHp":
      case "zoneCount":
        if (!("发动" in p)) fail("该查询需要技能程序");
        if (n.kind === "zoneCount" && n.owner === "阶段角色" && !otherPhase)
          fail("当前时机没有阶段角色");
        return;
      case "length":
        requireSymbol(n.cards.name, "cards");
        return;
      case "living":
      case "literal":
      case "hp":
      case "ap":
      case "playDamage":
      case "available":
        return;
      case "variable":
        requireSymbol(n.name, "number");
        return;
      case "floorDivide":
      case "subtract":
      case "minimum":
      case "add":
      case "multiply":
        if (
          n.kind === "floorDivide" &&
          (n.right.kind !== "literal" || !n.right.value)
        )
          fail("整除的除数必须为正整数常量");
        numeric(n.left);
        numeric(n.right);
        return;
      default:
        n satisfies never;
    }
  }
  const damaged =
    p.时机 === "对其他角色造成伤害后" ||
    p.时机 === "存活角色受到伤害后" ||
    p.时机 === "攻击牌造成伤害后" ||
    p.时机 === "对其他存活角色造成伤害后";
  if (p.时机 === "用牌") symbols.set("首名目标", "character");
  else if ("发动" in p) {
    if (p.条件) {
      path = [...prefix, "条件"];
      conditionScope(p.条件, false);
      path = prefix;
    }
    if (beforeDamage) symbols.set("伤害", "number");
    for (const [index, { input }] of p.发动.entries()) {
      path = [...prefix, "发动", index, "input", "maximum"];
      if ((input.kind === "spend" || input.kind === "cards") && input.maximum)
        numeric(input.maximum);
    }
    path = prefix;
    symbols.delete("伤害");
    if (otherPhase) symbols.set("阶段角色", "character");
    if (p.时机 === "回复生命点数后") {
      symbols.set("回复点数", "number");
      symbols.set("后续回复点数", "number");
    }
    if (p.时机 === "受到伤害后") symbols.set("后续受到点数", "number");
    if (p.时机 === "造成或受到伤害后") {
      symbols.set("造成点数", "number");
      symbols.set("受到点数", "number");
    }
    if (damaged || p.时机 === "任意角色受到伤害前")
      symbols.set("伤害目标", "character");
    if (p.时机 === "格挡响应后") symbols.set("响应来源", "character");
    if (p.时机 === "攻击牌指定目标后") symbols.set("攻击目标", "character");
    for (const [index, { name, input }] of p.发动.entries()) {
      path = [...prefix, "发动", index];
      if (
        input.kind === "cards" &&
        input.exact &&
        (!input.maximum || input.minimum !== 1)
      )
        fail("定量选牌需要明确张数");
      if (
        input.kind === "cards" &&
        input.all &&
        (input.maximum || input.minimum || input.同组 || !input.discard)
      )
        fail("弃置全部不能另行指定张数或分组");
      if (input.kind === "cards" && input.discard) paid.add(name);
      if (symbols.has(name)) fail(`重复绑定：${name}`);
      if (
        input.kind === "characters" &&
        input.pool === "attackRange" &&
        input.distance
      )
        fail("不能同时指定两种距离条件");
      if (
        input.kind === "characters" &&
        typeof input.maximum === "number" &&
        input.minimum > input.maximum
      )
        fail("目标数量范围无效");
      if (input.kind === "alternative" && p.发动.length !== 1)
        fail("备选费用须独立声明");
      if (
        input.kind === "paidCard" &&
        input.花色 &&
        (input.子类型 || input.本回合不同类型 || input.与自己放置的牌同花色)
      )
        fail("单牌条件冲突");
      if (input.kind === "paidCard" && input.子类型 && input.本回合不同类型)
        fail("单牌条件冲突");
      if (input.kind === "characters" && input.maximum === "paid") {
        if (used.has("pay")) fail("按人数付费不能重复声明行动点");
        used.add("pay");
      }
      if (
        input.kind === "paidCard" &&
        input.与自己放置的牌同花色 &&
        (!damaged || input.子类型 || input.本回合不同类型)
      )
        fail("同花色费用需要唯一条件和伤害目标");
      let slot: string;
      if (input.kind === "characters") {
        slot = "character";
      } else if (input.kind === "spend") {
        slot = "pay";
      } else if (input.kind === "cards" || input.kind === "paidCard") {
        slot = "card";
      } else {
        slot = input.kind;
      }
      if (input.kind === "cards" && "owner" in input.range) {
        if (input.discard && input.range.owner.kind !== "self")
          fail("不能用他人的牌支付费用");
        if (input.range.owner.kind === "variable")
          fail("选牌范围不能引用尚未选择的角色");
        role(input.range.owner);
      }
      if (used.has(slot)) fail(`当前发动协议仅支持一个同类输入：${slot}`);
      used.add(slot);
      symbols.set(name, input.kind === "alternative" ? "number" : input.kind);
    }
    path = prefix;
  }
  function role(ref: Actor) {
    if (ref.kind === "source" && !hasSource)
      fail("当前时机没有已确定的伤害来源");
    if (ref.kind === "variable") requireSymbol(ref.name, "character");
  }
  let cancellation = false;
  function check(step: Instruction, ...keys: (string | number)[]) {
    const parent = path;
    path = [...parent, ...keys];
    inspect?.(step, path, symbols);
    visit(step);
    path = parent;
  }
  function visit(step: Instruction): void {
    switch (step.kind) {
      case "swapEquipment":
        if (
          !("发动" in p) ||
          !p.发动.some(
            ({ name, input }) =>
              name === step.actors.name &&
              input.kind === "characters" &&
              input.minimum === 2 &&
              input.maximum === 2,
          )
        )
          fail("交换装备需要两名角色");
        if (symbols.has(step.name)) {
          fail("牌数差不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "number");
        check(step.body, "body");
        symbols.delete(step.name);
        return;
      case "each":
        if (symbols.get(step.actors.name) !== "characters")
          fail("遍历需要角色集合");
        if (symbols.has(step.name)) {
          fail("遍历角色不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "character");
        check(step.body, "body");
        symbols.delete(step.name);
        return;
      case "repeat":
        numeric(step.count);
        check(step.body, "body");
        return;
      case "judge":
        role(step.target);
        if (
          typeof step.test !== "string" &&
          symbols.get(step.test.card.name) !== "paidCard"
        )
          fail("判定比较需要已支付的单牌");
        check(step.yes, "yes");
        check(step.no, "no");
        return;
      case "trackDamage":
        check(step.damage, "damage");
        check(step.notDying, "notDying");
        return;
      case "ifSelf":
        role(step.actor);
        check(step.yes, "yes");
        check(step.no, "no");
        return;
      case "freeCards":
      case "extraRanges":
        numeric(step.count);
        return;
      case "restrictOthers":
        return;
      case "reduceHPLimit":
      case "reduceAPLimit":
      case "loseHp":
        numeric(step.count);
        return;
      case "endPhase":
      case "healTo":
        return;
      case "consume":
        if (
          typeof step.resource === "object" &&
          step.resource.owner &&
          !otherPhase
        )
          fail("缺少阶段角色");
        if (symbols.has(step.name)) {
          fail("消耗数量不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "number");
        check(step.body, "body");
        symbols.delete(step.name);
        return;
      case "splitDeck":
        numeric(step.count);
        return;
      case "defeat":
        return;
      case "ifSameRank":
        requireSymbol(step.cards.name, "cards");
        check(step.yes, "yes");
        check(step.no, "no");
        return;
      case "splitColor":
        requireSymbol(step.cards.name, "cards");
        if (
          step.first === step.second ||
          symbols.has(step.first) ||
          symbols.has(step.second)
        ) {
          fail("分配结果必须分别绑定");
          return;
        }
        symbols.set(step.first, "cards");
        symbols.set(step.second, "cards");
        check(step.body, "body");
        symbols.delete(step.first);
        symbols.delete(step.second);
        return;
      case "pickTarget":
        if (typeof step.pool === "object") role(step.pool);
        if (step.maximum) {
          numeric(step.maximum);
          if (step.required) fail("多目标选择不能指定单人必选");
        }
        if (symbols.has(step.name)) {
          fail("目标不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "character");
        check(step.body, "body");
        symbols.delete(step.name);
        return;
      case "eachCard":
      case "filterSuit":
      case "revealTop":
        if (step.kind !== "revealTop") {
          if (
            step.kind === "filterSuit" &&
            step.match === "current" &&
            p.时机 !== "用牌"
          )
            fail("缺少当前卡牌");
          if (paid.has(step.cards.name)) fail("已支付的牌只能引用张数");
          requireSymbol(step.cards.name, "cards");
        } else numeric(step.count);
        if (symbols.has(step.name)) {
          fail("牌集合不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "cards");
        check(step.body, "body");
        symbols.delete(step.name);
        return;
      case "extraDiscard":
        if (symbols.has(step.name)) {
          fail("弃牌数不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "number");
        check(step.body, "body");
        symbols.delete(step.name);
        return;
      case "relay":
      case "nearby":
        if (step.kind === "relay") numeric(step.initial);
        else role(step.center);
        if (symbols.has(step.name)) {
          fail("角色不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "character");
        check(step.body, "body");
        symbols.delete(step.name);
        return;
      case "alternate":
        role(step.first);
        role(step.second);
        if (
          step.stop.stopped === step.stop.other ||
          symbols.has(step.stop.stopped) ||
          symbols.has(step.stop.other)
        ) {
          fail("轮流打出的角色绑定冲突");
          return;
        }
        symbols.set(step.stop.stopped, "character");
        symbols.set(step.stop.other, "character");
        check(step.stop.body, "stop", "body");
        symbols.delete(step.stop.stopped);
        symbols.delete(step.stop.other);
        return;
      case "duel":
        role(step.initiator);
        role(step.opponent);
        check(step.赢, "赢");
        check(step.平, "平");
        check(step.输, "输");
        return;
      case "select":
        if (step.suitOf) {
          const ref = step.suitOf.name;
          if (
            step.rankOf ||
            step.pile ||
            step.gained ||
            step.subtype ||
            !("发动" in p) ||
            !p.发动.some(
              ({ input, name }) =>
                name === ref &&
                input.kind === "cards" &&
                input.同组 === "花色" &&
                input.minimum > 0 &&
                input.discard,
            )
          )
            fail("花色需要非空同花色弃牌费用");
        }
        if (
          step.zones.includes("角色牌上方") !== !!step.pile ||
          (step.pile && step.zones.length !== 1)
        )
          fail("角色牌上方须指定唯一牌堆");
        if (step.rankOf && (step.gained || step.subtype))
          fail("点数筛选与其他筛选冲突");
        if (step.rankOf) requireSymbol(step.rankOf.name, "cards");
        if (
          step.pile &&
          (!("有牌" in p) ||
            p.有牌?.名称 !== step.pile ||
            step.gained ||
            step.rankOf ||
            step.subtype)
        )
          fail("只能选择当前绑定的角色牌堆");
        if (
          step.gained &&
          (step.subtype ||
            p.时机 !== "摸牌阶段外获得牌后" ||
            step.owner.kind !== "self" ||
            step.chooser.kind !== "self" ||
            step.zones.length !== 1 ||
            step.zones[0] !== "手牌区")
        )
          fail("只能从自己刚获得的手牌中选择");
        role(step.owner);
        role(step.chooser);
        numeric(step.count);
        if (step.count.kind === "literal" && !step.count.value)
          fail("选牌数量必须为正");
        if (symbols.has(step.name)) {
          fail("选牌绑定不能遮蔽已有引用");
          return;
        }
        symbols.set(step.name, "cards");
        check(step.body, "body");
        symbols.delete(step.name);
        if (step.otherwise) check(step.otherwise, "otherwise");
        return;
      case "reveal":
      case "toDiscard":
      case "discard":
        if (paid.has(step.cards.name)) fail("已支付的牌只能引用张数");
        requireSymbol(step.cards.name, "cards");
        return;
      case "choose":
        role(step.chooser);
        if (step.options.every((branch) => branch.discard))
          fail("选择至少需要一个无需弃牌的分支");
        for (const [index, branch] of step.options.entries()) {
          if (branch.discard) numeric(branch.discard);
          check(branch.body, "options", index, "body");
        }
        return;
      case "damage":
        role(step.source);
        role(step.target);
        numeric(step.count);
        return;
      case "gain":
        if (paid.has(step.cards.name)) fail("已支付的牌只能引用张数");
        requireSymbol(step.cards.name, "cards");
        role(step.target);
        return;
      case "ifSource": {
        if (p.时机 !== "任意角色受到伤害前" || hasSource)
          fail("当前时机没有待收窄的伤害来源");
        const previous = hasSource;
        hasSource = true;
        check(step.consequent, "consequent");
        hasSource = previous;
        check(step.otherwise, "otherwise");
        return;
      }
      case "increaseDamage":
      case "reduceDamage":
        if (!beforeDamage && p.时机 !== "任意角色受到伤害前")
          fail("伤害修正只能在伤害结算前使用");
        numeric(step.count);
        return;
      case "sequence":
        for (const [index, child] of step.steps.entries())
          check(child, "steps", index);
        return;
      case "if":
        if (step.test.kind !== "noAura" && step.test.kind !== "activated") {
          numeric(step.test.left);
          numeric(step.test.right);
        }
        check(step.consequent, "consequent");
        if (step.otherwise) check(step.otherwise, "otherwise");
        return;
      case "skip":
        if (p.时机 !== step.phase) fail("只能跳过当前阶段");
        return;
      case "blockResponses":
      case "boostAttack":
      case "infuseAttack":
        if (
          p.时机 !== "攻击牌指定目标后" &&
          p.时机 !== "任意角色指定攻击目标后"
        )
          fail("只能在攻击牌指定目标后修改该次攻击");
        return;
      case "replaceJudgment": {
        if (p.时机 !== "判定结果生效前") fail("只能在判定结果生效前替换判定牌");
        if (step.card) {
          requireSymbol(step.card.name, "card");
          if (
            !("发动" in p) ||
            !p.发动.some(
              ({ input }) =>
                input.kind === "card" &&
                input.zones.every((z) => z === "手牌区"),
            )
          )
            fail("替换判定牌需要打出手牌");
        }
        return;
      }
      case "cancel":
        if (
          typeof p.时机 === "string"
            ? !beforeDamage || step.event !== "伤害结算前"
            : p.时机.事件 !== step.event
        )
          fail("取消指令与当前事件不匹配");
        if (cancellation) fail("同一响应不能重复取消");
        cancellation = true;
        return;
      case "restrict":
        role(step.target);
        return;
      case "turnDistance":
        role(step.from);
        role(step.to);
        return;
      case "skipPhases":
        if (p.时机 !== "进入开始阶段" || step.target.kind !== "self")
          fail("只能在自己的开始阶段预定后续跳过");
        role(step.target);
        return;
      case "attach":
      case "status":
      case "clearAura":
      case "clearStatuses":
        role(step.target);
        return;
      case "loseAP":
      case "shield":
      case "gainPoints":
      case "restoreAP":
      case "draw":
      case "heal":
        role(step.target);
        numeric(step.count);
        return;
      case "move":
        if (paid.has(step.card.name)) fail("已支付的牌只能引用张数");
        requireSymbol(
          step.card.name,
          symbols.get(step.card.name) === "cards" ? "cards" : "card",
        );
        role(step.target);
        return;
      case "distribute":
        numeric(step.count);
        for (const lane of step.lanes) {
          numeric(lane.count);
          if (lane.kind === "hand") role(lane.owner);
        }
        return;
      default:
        step satisfies never;
    }
  }
  function conditionScope(node: Predicate, previous: boolean): void {
    switch (node.kind) {
      case "equal":
      case "atLeast":
        numeric(node.left);
        numeric(node.right);
        break;
      case "cardName":
        if (p.时机 !== "攻击牌指定目标后" && p.时机 !== "出牌阶段使用手牌后")
          fail("当前时机没有用牌事件");
        break;
      case "exists":
        if (p.时机 !== "出牌阶段使用手牌后") fail("当前时机没有用牌事件");
        conditionScope(node.body, true);
        break;
      case "equipped":
        if (!damaged) fail("当前时机没有伤害目标");
        break;
      case "movedCount":
        if (p.时机 !== "获得手牌后" && p.时机 !== "摸牌阶段外获得牌后")
          fail("需要移牌事件");
        break;
      case "noAura":
        break;
      case "all":
      case "any":
        for (const child of node.terms) conditionScope(child, previous);
        break;
      case "same":
        if (p.时机 !== "出牌阶段使用手牌后") fail("当前时机没有用牌事件");
        if (
          !previous &&
          (node.left === "previous" || node.right === "previous")
        )
          fail("上一张牌尚未收窄");
        break;
      default:
        node satisfies never;
    }
  }
  check(p.效果, "效果");
}
