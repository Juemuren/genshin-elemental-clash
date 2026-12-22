import {
  type Activation,
  type Context,
  type Event,
  本回合发动次数,
  本阶段发动次数,
} from "@gec/dsl";
import { elementCodes } from "@gec/dsl/encoding";
import type { Numeric, Predicate, Program } from "@gec/dsl/language/ast";
import type {
  Allocation,
  BranchChoice,
  DiscardCost,
  Execution,
  JudgmentWait,
  ResponseWait,
  SelectionRequest,
  SelectionWait,
  SplitWait,
  TargetWait,
} from "@gec/dsl/runtime/program";
import { applyAttribute } from "./attributes";
import { type Resolution, selectCards, withPass } from "./core";
import {
  accepts,
  cardAction,
  cardGroups,
  cardId,
  characterId,
  discardInstances,
  instanceFace,
  moveCards,
  pay,
  payMaterials,
  readContext,
  scoped,
  seatOf,
  setTurnDistance,
  skipPhases,
  targetSets,
  targetsFor,
} from "./dsl";
import { cardConversions, convertedCard, visionElement } from "./dsl-skills";
import {
  acceptCost,
  answer,
  begin,
  chooseBranch,
  evaluate,
  step,
  waitForOrder,
} from "./interpreter";
import { isAttack, requireCardRule } from "./rules";
import { selectTargets } from "./targets";
import {
  type Card,
  type Distribution,
  type DuelWait,
  duelOptions,
  fighterAt,
  hiddenCard,
  requireAt,
  type Seat,
} from "./types";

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
    case "其他角色进入出牌阶段":
      return event.种类 === "进入阶段" && event.阶段 === "出牌阶段";
    case "其他角色进入开始阶段":
    case "进入开始阶段":
      return event.种类 === "进入阶段" && event.阶段 === "开始阶段";
    case "其他角色结束出牌阶段":
      return event.种类 === "结束阶段" && event.阶段 === "出牌阶段";
    case "其他角色进入结束阶段":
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
    case "对其他角色造成伤害后":
    case "存活角色受到伤害后":
    case "对其他存活角色造成伤害后":
      return event.种类 === "伤害结算后";
    case "攻击牌造成伤害后":
    case "受到攻击牌伤害后":
      return event.种类 === "伤害结算后" && event.是攻击牌;
    case "任意角色受到伤害前":
    case "受到伤害前":
    case "受到其他角色伤害前":
    case "受到有来源伤害前":
      return event.种类 === "伤害结算前";
    default:
      return timing satisfies never;
  }
}

function zoneCount(c: Context, phase?: string) {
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

  switch (event.种类) {
    case "结束阶段":
    case "进入阶段": {
      const other =
        program.时机 === "其他角色结束出牌阶段" ||
        program.时机 === "其他角色进入开始阶段" ||
        program.时机 === "其他角色进入出牌阶段" ||
        program.时机 === "其他角色进入结束阶段";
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
      if (program.时机 === "对其他角色造成伤害后") {
        if (event.来源 !== c.自己 || event.角色 === c.自己) return;
        break;
      }
      if (program.时机 === "对其他存活角色造成伤害后") {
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
      if (program.时机 === "受到其他角色伤害前" && event.来源 === c.自己)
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
function enqueue(game: Resolution, state: Execution) {
  if (state.remaining.length) game.push(state);
}
export function advanceProgram(game: Resolution, state: Execution) {
  const seat = seatOf(game, state.self);
  const instruction = state.remaining[0]?.kind;
  const phase = state.locals.find(
    (l) => l.kind === "character" && l.name === "阶段角色",
  );
  const result = step(state, {
    phaseAP:
      phase?.kind === "character"
        ? fighterAt(game.state.fighters, seatOf(game, phase.value)).ap
        : undefined,
    get activated() {
      return (game.state.activations ?? [])
        .filter((a) => a.seat === seat)
        .map((a) => a.skill);
    },
    attached: !!fighterAt(game.state.fighters, seat).aura,
    lostHp: game.limit(seat, "HP") - fighterAt(game.state.fighters, seat).hp,
    zoneCount: zoneCount(
      readContext(game, seat),
      phase?.kind === "character" ? phase.value : undefined,
    ),
    living: game.livingCount,
    hp: fighterAt(game.state.fighters, seat).hp,
    ap: fighterAt(game.state.fighters, seat).ap,
    available: game.availableCards,
    playDamage: game.state.playDamage?.[seat] ?? 0,
  });
  if (result.kind === "done") {
    game.recordTrace({
      kind: "done",
      program: state.program,
      self: state.self,
      instruction,
      remaining: 0,
      locals: state.locals,
    });
    return;
  }
  const { next, command } = result;
  game.recordTrace({
    kind: "step",
    program: state.program,
    self: state.self,
    instruction,
    command: command.kind,
    remaining: next.remaining.length,
    locals: state.locals,
  });
  const skill = state.card ? undefined : state.program;
  if (command.kind === "revealTop" || command.kind === "filterSuit") {
    let value: string[];
    if (command.kind === "revealTop") {
      const cards = game.take(command.count);
      game.returnToDeck(cards, "top");
      if (cards.length)
        game.log(
          {
            kind: "showCards",
            character: game.characterRef(seat),
            materials: cards,
          },
          [seat],
        );
      value = cards.map(cardId);
    } else {
      const suits = command.cards.map((id) => instanceFace(game, id).suit);
      value = command.cards.filter((_, i) => {
        const suit = requireAt(suits, i, "花色");
        return command.match === "current"
          ? suit === state.card?.suit
          : suits.indexOf(suit) !== suits.lastIndexOf(suit);
      });
    }
    enqueue(game, next);
    enqueue(game, {
      ...next,
      remaining: [command.body],
      locals: [...next.locals, { kind: "cards", name: command.name, value }],
    });
    return;
  }
  if (command.kind === "alternate") {
    promptResponse(game, { ...command, next });
    return;
  }
  if (command.kind === "duel") {
    const a = seatOf(game, command.initiator),
      b = seatOf(game, command.opponent);
    if (
      !fighterAt(game.state.fighters, a).hand.length ||
      !fighterAt(game.state.fighters, b).hand.length
    ) {
      enqueue(game, next);
      return;
    }
    const { 赢, 平, 输 } = command;
    promptDuel(
      game,
      { kind: "duel", seats: [a, b], next, branches: { 赢, 平, 输 } },
      a,
    );
    return;
  }
  if (command.kind === "select") {
    promptSelection(game, command, next);
    return;
  }
  if (command.kind === "swapEquipment") {
    const [a, b] = command.actors;
    if (a === undefined || b === undefined) throw new Error("交换装备缺少角色");
    const equipment = (owner: string) =>
      fighterAt(game.state.fighters, seatOf(game, owner)).piles.装备区 ?? [];
    const value = Math.abs(equipment(a).length - equipment(b).length);
    const transfer = (from: string, to: string) => ({
      来源: { 持有者: from, 区域列表: ["装备区"] as const },
      去向: { 区域: "装备区" as const, 持有者: to },
    });
    moveCards(
      game,
      seatOf(game, next.self),
      skill,
      transfer(a, b),
      transfer(b, a),
    );
    enqueue(game, next);
    enqueue(game, {
      ...next,
      locals: [...next.locals, { kind: "number", name: command.name, value }],
      remaining: [command.body],
    });
    return;
  }
  if (command.kind === "eachCard") {
    enqueue(game, next);
    for (const card of [...command.cards].reverse())
      enqueue(game, {
        ...next,
        locals: [
          ...next.locals,
          { kind: "cards", name: command.name, value: [card] },
        ],
        remaining: [command.body],
      });
    return;
  }
  if (command.kind === "extraDiscard") {
    game.push({
      kind: "discardRelay",
      mode: "extra",
      op: command,
      next,
      previous: 0,
    });
    return;
  }
  if (command.kind === "relay") {
    const remaining = readContext(game, seat)
      .存活角色.filter((t) => t !== next.self)
      .map((t) => seatOf(game, t));
    const relay = {
      kind: "discardRelay" as const,
      mode: "others" as const,
      op: command.op,
      next,
      previous: command.initial,
      remaining,
    };
    if (remaining.length === 1 && remaining[0] !== undefined) {
      const [target] = remaining;
      game.waitFor({
        seat,
        title: { kind: "chooseSkillTarget", skill: next.program },
        handler: { kind: "relayTarget", relay, target },
        options: [
          {
            id: "0",
            label: {
              kind: "targetOption",
              characters: [game.characterId(target)],
            },
            targets: [target],
          },
        ],
      });
    } else game.push(relay);
    return;
  }
  if (command.kind === "each" || command.kind === "nearby") {
    enqueue(game, next);
    const c = readContext(game, seat);
    const actors =
      command.kind === "each"
        ? command.actors
        : c.存活角色.filter(
            (t) => t !== command.center && c.查询距离(command.center, t) === 1,
          );
    for (const value of [...actors].reverse())
      enqueue(game, {
        ...next,
        locals: [
          ...next.locals,
          { kind: "character", name: command.name, value },
        ],
        remaining: [command.body],
      });
    return;
  }
  if (command.kind === "judge") {
    if (!skill) throw new Error("技能判定缺少来源");
    const target = seatOf(game, command.target);
    game.judge(1, {
      kind: "program",
      seat: target,
      skill,
      continuation: { next, op: command.op },
    });
    return;
  }
  if (command.kind === "consume") {
    const fighter = fighterAt(game.state.fighters, seat);
    const r = command.resource;
    let owner = state.self;
    if (typeof r === "object" && r.owner) {
      if (phase?.kind !== "character") throw new Error("缺少阶段角色");
      owner = phase.value;
    }
    const value =
      r === "护盾"
        ? fighter.sp
        : discardInstances(
            game,
            seat,
            scoped(game, {
              持有者: owner,
              区域列表: [r === "装备区" ? "装备区" : "角色牌上方"],
              名称: typeof r === "object" ? r.pile : undefined,
            }).map(cardId),
          );
    if (r === "护盾") fighter.sp = 0;
    enqueue(game, next);
    enqueue(game, {
      ...next,
      remaining: [command.body],
      locals: [...next.locals, { kind: "number", name: command.name, value }],
    });
    return;
  }
  if (command.kind === "splitColor" || command.kind === "splitDeck") {
    const cards =
      command.kind === "splitDeck"
        ? game.take(command.count)
        : command.cards.map((id) => instanceFace(game, id));
    if (command.kind === "splitDeck") game.returnToDeck(cards, "top");
    if (!cards.length) return enqueue(game, next);
    const wait: SplitWait = {
      kind: "split",
      preview: cards.map((c) => c.id),
      next,
      op:
        command.kind === "splitDeck"
          ? { kind: "splitDeck", group: command.group }
          : command.op,
    };
    return promptSplit(game, wait);
  }
  if (command.kind === "ifSameRank") {
    const { op, cards } = command;
    const ranks = new Set(cards.map((id) => instanceFace(game, id).rank));
    const found = scoped(game, {
      持有者: state.self,
      名称: op.pile,
      区域列表: ["角色牌上方"],
    }).some((c) => ranks.has(c.rank));
    enqueue(game, {
      ...next,
      remaining: [found ? op.yes : op.no, ...next.remaining],
    });
    return;
  }
  if (command.kind === "defeat") {
    game.die(seat);
    enqueue(game, next);
    return;
  }
  if (command.kind === "pickTarget") {
    const { op, maximum } = command;
    const options = targetSets(
      targetCandidates(game, seat, op.pool, next),
      maximum,
    ).filter((set) => set.length);
    const [first, ...rest] = options.map((targets, i) => ({
      id: String(i + (op.required ? 0 : 1)),
      targets,
      label: {
        kind: "targetOption" as const,
        characters: targets.map((t) => game.characterId(t)),
      },
    }));
    if (!first) return enqueue(game, next);
    game.waitFor({
      seat,
      title: { kind: "chooseSkillTarget", skill: state.program },
      handler: { kind: "pickTarget", options, next, op },
      options: op.required ? [first, ...rest] : withPass([first, ...rest]),
    });
    return;
  }
  if (command.kind === "choose") {
    const who = seatOf(game, command.chooser);
    const options = command.options.filter(
      (branch) =>
        branch.discard <= fighterAt(game.state.fighters, who).hand.length &&
        (branch.body.kind !== "pickTarget" ||
          !branch.body.required ||
          targetCandidates(game, seat, branch.body.pool, next).length > 0),
    );
    const [first, ...rest] = options.map(({ label }, i) => ({
      id: String(i),
      label: { kind: "effectOption" as const, option: label },
    }));
    if (!first) throw new Error("选择缺少合法分支");
    game.waitFor({
      seat: who,
      title: { kind: "chooseEffectOption" },
      handler: { kind: "branchChoice", next, options },
      options: [first, ...rest],
    });
    return;
  }
  if (command.kind === "preview") {
    const discard = command.source === "discard";
    const preview = discard
      ? game.state.discard.slice(0, command.count)
      : game.take(command.count);
    if (game.state.result) return;
    if (!discard) game.returnToDeck(preview, "top");
    const ids = preview.map((c) => c.id);
    const lanes = command.lanes.map((lane): Distribution["lanes"][number] =>
      lane.kind === "hand"
        ? {
            zone: "手牌区",
            owner: seatOf(game, lane.owner),
            count: lane.count,
            faceDown: false,
          }
        : {
            zone: "牌堆",
            order: lane.kind,
            count: lane.count,
            faceDown: false,
          },
    );
    game.waitFor({
      seat,
      title: { kind: "orderCards", skill: state.program, count: command.count },
      preview,
      handler: {
        ...waitForOrder(next, command.lanes, ids),
        ...(discard ? { source: "discard" as const } : {}),
      },
      options: [
        {
          id: "confirm",
          label: { kind: "confirmOrder" },
          selection: {
            count: command.count,
            cards: ids,
            distribution: {
              source: discard ? { zones: ["弃牌堆"] } : "top",
              lanes,
            },
          },
        },
      ],
    });
    return;
  }
  if (
    !(
      skill &&
      (command.kind === "attach" ||
        command.kind === "heal" ||
        command.kind === "healTo")
    ) &&
    command.kind !== "draw" &&
    command.kind !== "gain" &&
    command.kind !== "move" &&
    command.kind !== "toDiscard" &&
    command.kind !== "discard"
  )
    enqueue(game, next);
  switch (command.kind) {
    case "reveal":
      if (command.cards.length)
        game.log(
          {
            kind: "showCards",
            character: game.characterRef(seat),
            materials: command.cards.map((id) => instanceFace(game, id)),
          },
          [seat],
        );
      break;
    case "toDiscard":
      moveCards(game, seat, skill, {
        来源: command.cards,
        去向: { 区域: "弃牌堆" },
      });
      enqueue(game, next);
      break;
    case "discard":
      discardInstances(game, seat, command.cards);
      enqueue(game, next);
      break;
    case "gain":
      moveCards(game, seat, skill, {
        来源: command.cards,
        去向: { 区域: "手牌区", 持有者: command.target },
      });
      enqueue(game, next);
      break;
    case "increaseDamage":
    case "reduceDamage": {
      const victim =
        game.rules.skills[state.program]?.program?.时机 === "任意角色受到伤害前"
          ? state.locals.find(
              (l) => l.kind === "character" && l.name === "伤害目标",
            )
          : undefined;
      const target =
        victim?.kind === "character" ? seatOf(game, victim.value) : seat;
      const parent = [...game.state.stack]
        .reverse()
        .find((frame) => frame.kind === "defend");
      if (parent?.kind !== "defend" || parent.hit.target !== target)
        throw new Error("缺少对应的伤害帧");
      parent.hit.amount = Math.max(
        0,
        parent.hit.amount +
          (command.kind === "reduceDamage" ? -command.count : command.count),
      );
      break;
    }
    case "healTo":
      game.heal(
        seat,
        Math.max(0, command.value - fighterAt(game.state.fighters, seat).hp),
      );
      enqueue(game, next);
      break;
    case "freeCards":
    case "extraRanges": {
      const amounts = game.state[command.kind] ?? {};
      game.state[command.kind] = amounts;
      amounts[seat] = (amounts[seat] ?? 0) + command.count;
      break;
    }
    case "restrictOthers": {
      game.state.restrictions ??= [];
      for (const 角色 of readContext(game, seat).存活角色)
        if (角色 !== state.self)
          for (const 牌名 of command.cards)
            for (const 操作 of command.operations)
              game.state.restrictions.push({ 角色, 操作, 牌名 });
      break;
    }
    case "reduceHPLimit": {
      const f = fighterAt(game.state.fighters, seat);
      f.hpLimit = Math.max(0, game.limit(seat, "HP") - command.count);
      f.hp = Math.min(f.hp, f.hpLimit);
      if (f.hp <= 0) game.push({ kind: "dying", seat });
      break;
    }
    case "reduceAPLimit": {
      const f = fighterAt(game.state.fighters, seat);
      f.apLimit = Math.max(0, game.limit(seat, "AP") - command.count);
      f.ap = Math.min(f.ap, f.apLimit);
      break;
    }
    case "loseHp": {
      const f = fighterAt(game.state.fighters, seat);
      f.hp -= command.count;
      if (f.hp <= 0) game.push({ kind: "dying", seat });
      break;
    }
    case "endPhase":
      game.state.endPhaseEffects ??= [];
      game.state.endPhaseEffects.push(
        ...command.effects.map((effect) => ({ 角色: state.self, ...effect })),
      );
      break;
    case "damage": {
      const target = seatOf(game, command.target);
      let receipt: number | undefined;
      if ("notDying" in command) {
        receipt = game.state.damageSerial = (game.state.damageSerial ?? 0) + 1;
        game.push({
          kind: "damageReceipt",
          receipt,
          continuation: { ...next, remaining: [command.notDying] },
        });
      }
      if (!fighterAt(game.state.fighters, target).dead && command.count > 0) {
        const hit = {
          ...(receipt === undefined ? {} : { receipt }),
          ...(state.card ? { card: state.card } : {}),
          source: seatOf(game, command.source),
          target,
          amount: command.count,
          element:
            command.element === "神之眼"
              ? visionElement(game, seatOf(game, command.source))
              : command.element && elementCodes[command.element],
        };
        if (
          state.card &&
          isAttack(requireCardRule(game.rules, state.card.kind))
        )
          game.attack(hit);
        else game.damage(hit);
      }
      break;
    }
    case "skip":
      skipPhases(game, state.self, command.phase);
      break;
    case "move":
      moveCards(game, seat, skill, {
        来源: command.cards,
        去向: {
          区域: "角色牌上方",
          持有者: command.target,
          名称: command.pile,
          朝向: command.face,
        },
      });
      enqueue(game, next);
      break;
    case "draw": {
      const target = seatOf(game, command.target);
      game.draw(target, command.count, skill ? { skill, seat } : undefined);
      enqueue(game, next);
      break;
    }
    case "blockResponses":
    case "boostAttack":
    case "infuseAttack": {
      const attack = game.state.stack.findLast(
        (frame) =>
          frame.kind === "attackResponse" &&
          frame.hit.card &&
          cardId(frame.hit.card) === state.attackCard,
      );
      if (attack?.kind !== "attackResponse") break;
      if (command.kind === "blockResponses")
        attack.hit.blockedResponses = [
          ...(attack.hit.blockedResponses ?? []),
          ...command.cards,
        ];
      else if (command.kind === "boostAttack")
        attack.hit.amount += command.amount;
      else
        attack.hit.element =
          command.element === "神之眼"
            ? visionElement(game, seat)
            : elementCodes[command.element];
      break;
    }
    case "replaceJudgment": {
      const judgment = game.state.stack.findLast(
        (frame) => frame.kind === "judgeResult",
      );
      if (!skill || judgment?.kind !== "judgeResult")
        throw new Error("缺少待替换的判定牌");
      const replacement =
        command.card === undefined
          ? game.take(1)[0]
          : fighterAt(game.state.fighters, seat).hand.find(
              (card) => cardId(card) === command.card,
            );
      if (!replacement) break;
      if (command.card !== undefined) {
        game.removeForUse(seat, replacement.id);
        game.state.discard.pop();
      }
      game.state.discard.push(judgment.card);
      judgment.card = replacement;
      game.log(
        {
          kind: "judgmentReplaced",
          character: game.characterRef(seat),
          skill,
          face: replacement,
        },
        [seat],
      );
      break;
    }
    case "cancel": {
      const kind =
        command.event === "附着元素前" ? "applyAttachment" : "defend";
      const index = game.state.stack.findLastIndex(
        (frame) => frame.kind === kind,
      );
      const frame = game.state.stack[index];
      if (!skill || frame?.kind !== kind || frame.hit.target !== seat)
        throw new Error("没有对应的待取消事件");
      game.spliceFrames(index, 1);
      if (kind === "defend")
        game.log(
          {
            kind: "damagePrevented",
            character: game.characterRef(seat),
            skill,
          },
          [seat],
        );
      break;
    }
    case "restrict":
      game.state.restrictions ??= [];
      game.state.restrictions.push({
        角色: command.target,
        ...command.rule,
        ...(command.rule.操作 === "造成伤害"
          ? { 操作: "造成伤害" as const, 对象: state.self }
          : {}),
        ...("对象" in command.rule && command.rule.对象 === "本技能"
          ? { 对象: state.program }
          : {}),
      });
      break;
    case "turnDistance":
      setTurnDistance(
        game,
        seat,
        skill,
        command.from,
        command.to,
        command.distance,
      );
      break;
    case "gainPoints":
      game.changePoints(
        seatOf(game, command.target),
        command.point,
        command.count,
      );
      break;
    case "clearAura":
    case "clearStatuses":
    case "attach":
    case "status":
    case "restoreAP":
    case "heal":
    case "skipPhases":
    case "loseAP":
    case "shield":
      applyAttribute(game, seatOf(game, command.target), command);
      if (skill && (command.kind === "attach" || command.kind === "heal"))
        enqueue(game, next);
      break;
    default:
      command satisfies never;
  }
}
export function resumeAllocation(
  game: Resolution,
  waiting: Allocation,
  ids: number[],
) {
  const result = answer(waiting, { kind: "order", ids });
  if (!result.ok) throw new Error("未校验的分配回答");
  const top = (
    waiting.source === "discard" ? game.state.discard : game.state.deck
  ).slice(0, waiting.preview.length);
  if (waiting.preview.some((id, i) => top[i]?.id !== id))
    throw new Error("预览牌已移动");
  const { next, groups } = result;
  const instances = new Map(top.map((card) => [card.id, cardId(card)]));
  const moves = groups.map(
    ({ lane, cards }): Parameters<typeof moveCards>[3] => ({
      来源: cards.map((id) => {
        const instance = instances.get(id);
        if (instance === undefined) throw new Error("分配牌不属于预览");
        return instance;
      }),
      去向:
        lane.kind === "hand"
          ? { 区域: "手牌区", 持有者: lane.owner }
          : { 区域: "牌堆", 位置: lane.kind === "top" ? "顶" : "底" },
    }),
  );
  moveCards(game, seatOf(game, next.self), next.program, ...moves);
  enqueue(game, next);
}

export function resumeChoice(
  game: Resolution,
  seat: Seat,
  waiting: BranchChoice,
  option: string,
) {
  const result = chooseBranch(
    waiting,
    { kind: "choose", index: Number(option) },
    fighterAt(game.state.fighters, seat).hand.map((c) => c.id),
  );
  if (!result) throw new Error("未校验的分支选择");
  if (result.kind === "resolving") {
    enqueue(game, result);
    return;
  }
  game.waitFor({
    seat,
    title: { kind: "selectCards", skill: result.next.program },
    handler: result,
    options: [
      {
        id: "confirm",
        label: { kind: "confirmCardSelection" },
        selection: { count: result.count, cards: [...result.candidates] },
      },
    ],
  });
}
export function resumeCost(
  game: Resolution,
  seat: Seat,
  waiting: DiscardCost,
  cards: number[],
) {
  const next = acceptCost(waiting, { kind: "discard", cards });
  if (!next) throw new Error("未校验的弃牌");
  const ids = cards.map((id) => {
    const face = fighterAt(game.state.fighters, seat).hand.find(
      (c) => c.id === id,
    );
    if (!face) throw new Error("选择的手牌已移区");
    return cardId(face);
  });
  pay(game, seat, { 种类: "弃置牌", 牌: ids });
  enqueue(game, next);
}

function inRange(game: Resolution, request: SelectionRequest) {
  const cards = scoped(game, {
    持有者: request.owner,
    区域列表: request.zones,
    名称: request.pile,
  });
  if (request.instances) {
    const byId = new Map(cards.map((c) => [cardId(c), c]));
    return request.instances.flatMap((id) => byId.get(id) ?? []);
  }
  if (request.suitInstance) {
    const suit = instanceFace(game, request.suitInstance).suit;
    return cards.filter((c) => c.suit === suit);
  }
  if (request.rankInstance) {
    const rank = instanceFace(game, request.rankInstance).rank;
    return cards.filter((c) => c.rank === rank);
  }
  if (!request.subtype) return cards;
  const c = readContext(game, seatOf(game, request.chooser));
  return cards.filter(
    (card) => c.获取卡牌信息(cardId(card)).子类型 === request.subtype,
  );
}
function promptSelection(
  game: Resolution,
  request: SelectionRequest,
  next: Execution,
) {
  const cards = inRange(game, request);
  const enough = cards.length >= request.count;
  const conceal =
    game.rules.mode.concealResponses &&
    request.otherwise &&
    request.zones.includes("手牌区") &&
    !request.instances;
  if (!request.count || (!enough && !conceal)) {
    enqueue(
      game,
      request.otherwise
        ? { ...next, remaining: [request.otherwise, ...next.remaining] }
        : next,
    );
    return;
  }
  const seat = seatOf(game, request.chooser);
  const hand = fighterAt(game.state.fighters, seat).hand;
  const preview =
    request.instances || cards.some((card) => !hand.includes(card))
      ? cards.map((card) => {
          const hidden =
            (!hand.includes(card) &&
              fighterAt(
                game.state.fighters,
                seatOf(game, request.owner),
              ).hand.includes(card)) ||
            (card.faceDown && card.placedBy !== seat);
          return hidden ? hiddenCard(card) : card;
        })
      : undefined;
  const selection = selectCards(cards, request.count);
  const option = {
    id: "confirm",
    label: { kind: "confirmCardSelection" as const },
    selection,
  };
  game.waitFor({
    seat,
    title: next.card
      ? { kind: "selectCards", card: next.card.kind }
      : { kind: "selectCards", skill: next.program },
    handler: { kind: "selection", request, next, candidates: selection.cards },
    options: request.otherwise ? withPass(enough ? [option] : []) : [option],
    preview,
  });
}
export function resumeSelection(
  game: Resolution,
  wait: SelectionWait,
  option: string,
  ids: number[],
) {
  const { request, next, candidates } = wait;
  if (option === "pass" && request.otherwise && !ids.length) {
    enqueue(game, {
      ...next,
      remaining: [request.otherwise, ...next.remaining],
    });
    return;
  }
  if (
    option !== "confirm" ||
    ids.length !== request.count ||
    new Set(ids).size !== ids.length
  )
    throw new Error("非法选牌回答");
  const available = inRange(game, request);
  const value = ids.map((id) => {
    const card = available.find((c) => c.id === id);
    if (!card || !candidates.includes(id)) throw new Error("选择的牌已移区");
    return cardId(card);
  });
  // 子帧独享本次选择的局部变量，退出时由父帧恢复原作用域。
  enqueue(game, next);
  enqueue(game, {
    ...next,
    remaining: [request.body],
    locals: [...next.locals, { kind: "cards", name: request.name, value }],
  });
}

function responses(game: Resolution, wait: ResponseWait) {
  const { first, op, next } = wait;
  const target = seatOf(game, first);
  const event = { 种类: "请求打出手牌", 角色: first, 来源: next.self } as const;
  const context = readContext(game, seatOf(game, next.self), event);
  const candidates = fighterAt(game.state.fighters, target).hand.filter(
    (card) =>
      accepts(op.requirement, context.获取卡牌信息(cardId(card))) &&
      cardAction(game, target, card, "打出", event),
  );
  const conversions = game.skillIds(target).flatMap((skill) =>
    cardConversions(game, target, skill, "打出").flatMap(
      ({ cards, count, as }) => {
        const virtual = convertedCard(game, cards.slice(0, count), as);
        if (!cardAction(game, target, virtual, "打出", event)) return [];
        const info = context.获取卡牌信息(
          cardId(requireAt(cards, 0, "转化材料")),
        );
        const 子类型 = requireCardRule(game.rules, as).template?.子类型;
        return accepts(op.requirement, { ...info, 名称: as, 子类型 })
          ? [{ cards, count, virtual, skill }]
          : [];
      },
    ),
  );
  return { candidates, conversions };
}
function stopResponses(
  game: Resolution,
  { op, first, second, next }: ResponseWait,
) {
  enqueue(game, next);
  enqueue(game, {
    ...next,
    remaining: [op.body],
    locals: [
      ...next.locals,
      { kind: "character", name: op.stopped, value: first },
      { kind: "character", name: op.other, value: second },
    ],
  });
}
function promptResponse(game: Resolution, wait: ResponseWait) {
  const seat = seatOf(game, wait.first);
  if (!game.canUseCards(seat)) return stopResponses(game, wait);
  const { candidates, conversions } = responses(game, wait);
  if (
    !candidates.length &&
    !conversions.length &&
    !game.rules.mode.concealResponses
  )
    return stopResponses(game, wait);
  game.waitFor({
    seat,
    title: { kind: "playResponse" },
    handler: wait,
    options: withPass([
      ...candidates.map((face) => ({
        id: cardId(face),
        label: { kind: "card" as const, face },
        responseCard: face.id,
      })),
      ...conversions.map(({ cards, count, virtual, skill }, i) => ({
        activationSkill: skill,
        id: `当作:${i}`,
        label: { kind: "playCard" as const, face: virtual },
        selection: selectCards(cards, count),
      })),
    ]),
  });
}
export function resumeResponse(
  game: Resolution,
  wait: ResponseWait,
  option: string,
  ids: number[],
) {
  if (option === "pass" && !ids.length) return stopResponses(game, wait);
  const { op, first, next } = wait;
  const seat = seatOf(game, first);
  if (!game.canUseCards(seat)) throw new Error("无法打出手牌");
  const { candidates, conversions } = responses(game, wait);
  const conversion = conversions.find((_, i) => option === `当作:${i}`);
  let face: Card | undefined;
  if (conversion) {
    if (
      !ids.length ||
      ids.length !== conversion.count ||
      new Set(ids).size !== ids.length
    )
      throw new Error("打出材料数量无效");
    const materials = ids.map((id) => {
      const card = conversion.cards.find((c) => c.id === id);
      if (!card) throw new Error("打出材料无效");
      return card;
    });
    payMaterials(game, seat, materials);
    face = convertedCard(game, materials, conversion.virtual.kind);
    game.log(
      {
        kind: "convertedResponse",
        character: game.characterRef(seat),
        skill: conversion.skill,
        materials,
        face,
      },
      [seat, seatOf(game, next.self)],
    );
  } else {
    face = candidates.find((c) => cardId(c) === option);
    if (!face || ids.length) throw new Error("打出的牌已离开手牌");
    game.removeForUse(seat, face.id);
    game.log(
      { kind: "playedResponse", character: game.characterRef(seat), face },
      [seat, seatOf(game, next.self)],
    );
  }
  if (op.once) return enqueue(game, next);
  enqueue(game, {
    ...next,
    remaining: [
      { ...op, first: op.second, second: op.first },
      ...next.remaining,
    ],
  });
}

export function resumeJudgment(
  game: Resolution,
  { op, next }: JudgmentWait,
  face: Card,
) {
  const c = readContext(game, seatOf(game, next.self));
  const judged = c.获取卡牌信息(cardId(face));
  const test = op.test;
  let matches: boolean;
  if (test === "黑色") matches = judged.颜色 === "黑色";
  else {
    const paid = next.locals.find((x) => x.name === test.card.name);
    if (paid?.kind !== "card") throw new Error("缺少判定比较的支付牌");
    matches = judged[test.field] === c.获取卡牌信息(paid.value)[test.field];
  }
  enqueue(game, {
    ...next,
    remaining: [matches ? op.yes : op.no, ...next.remaining],
  });
}
function targetCandidates(
  game: Resolution,
  seat: Seat,
  pool: TargetWait["op"]["pool"],
  next: Execution,
) {
  if (typeof pool === "object") {
    const target = next.locals.find((l) => l.name === pool.name);
    if (target?.kind !== "character") throw new Error("缺少候选角色");
    return [...new Set([seat, seatOf(game, target.value)])].filter(
      (i) => !fighterAt(game.state.fighters, i).dead,
    );
  }
  if (pool === "附着水元素的角色" || pool === "距离为一的角色") {
    const c = readContext(game, seat);
    return c.存活角色
      .filter((t) =>
        pool === "附着水元素的角色"
          ? c.获取角色信息(t).附着元素 === "水"
          : c.查询距离(c.自己, t) === 1,
      )
      .map((t) => seatOf(game, t));
  }
  const spec = (
    {
      存活角色: { 范围: "存活角色" },
      其它角色: { 范围: "其它角色" },
      距离为一的其它角色: { 范围: "其它角色", 距离: 1 },
      自己或距离为一: { 范围: "存活角色", 距离: "自己或距离为一" },
      攻击范围内的其它角色: { 范围: "其它角色", 距离: "攻击范围内" },
    } as const
  )[pool];
  return targetsFor(
    game,
    selectTargets({ ...spec, 数量: 1 }, readContext(game, seat)),
  );
}
export function resumeTarget(
  game: Resolution,
  { op, next, options }: TargetWait,
  option: string,
) {
  if (option === "pass" && !op.required) return enqueue(game, next);
  const selected = options[Number(option) - (op.required ? 0 : 1)];
  const seat = seatOf(game, next.self);
  const legal = targetCandidates(game, seat, op.pool, next);
  if (!selected?.every((t) => legal.includes(t)))
    throw new Error("选择目标失效");
  enqueue(game, next);
  for (const target of game.seatsFrom(seat).reverse())
    if (selected.includes(target))
      enqueue(game, {
        ...next,
        remaining: [op.body],
        locals: [
          ...next.locals,
          {
            kind: "character",
            name: op.name,
            value: characterId(game, target),
          },
        ],
      });
}
type SplitLane = Distribution["lanes"][number];
type SplitLanes = [SplitLane, SplitLane];
function splitOptions(game: Resolution, wait: SplitWait) {
  const { preview, next, op } = wait;
  const seat = seatOf(game, next.self);
  const top = game.state.deck.slice(0, preview.length);
  if (preview.some((id, i) => top[i]?.id !== id))
    throw new Error("预览牌已移动");
  const n = preview.length;
  if (op.kind === "splitDeck") {
    const groups = op.group
      ? [...new Set(top.map((c) => c.suit))].map((suit) =>
          top.filter((c) => c.suit === suit),
        )
      : undefined;
    if (groups && groups.length > 2) return [];
    const plans =
      groups?.length === 2
        ? groups.map((g) => ({
            i: g.length,
            ids: [...g, ...top.filter((c) => !g.includes(c))].map((c) => c.id),
          }))
        : Array.from({ length: n + 1 }, (_, i) => ({ i, ids: preview })).filter(
            ({ i }) => !groups || !i || i === n,
          );
    return plans.map(({ i, ids }, index) => ({
      id: String(index),
      label: { kind: "deckSplit" as const, top: i, bottom: n - i },
      selection: {
        count: n,
        cards: ids,
        distribution: {
          ...(op.group ? { groupBy: op.group } : {}),
          source: "top" as const,
          lanes: [
            {
              zone: "牌堆" as const,
              order: "top" as const,
              faceDown: false,
              count: i,
            },
            {
              zone: "牌堆" as const,
              order: "bottom" as const,
              faceDown: false,
              count: n - i,
            },
          ] satisfies SplitLanes,
        },
      },
    }));
  }
  const c = readContext(game, seat);
  const groups = cardGroups(top, (card) => c.获取卡牌信息(cardId(card)), {
    同组: "颜色",
  });
  return groups.map(({ cards }, i) => ({
    id: groups.length === 1 ? "confirm" : String(i),
    label: { kind: "confirmOrder" as const },
    selection: {
      count: n,
      cards: [...cards, ...top.filter((card) => !cards.includes(card))].map(
        (card) => card.id,
      ),
      distribution: {
        source: "shown" as const,
        groupBy: "颜色" as const,
        lanes: [
          {
            zone: "手牌区" as const,
            owner: seat,
            faceDown: false,
            count: cards.length,
          },
          {
            zone: "手牌区" as const,
            owner: "other" as const,
            count: n - cards.length,
          },
        ] satisfies SplitLanes,
      },
    },
  }));
}
function promptSplit(game: Resolution, wait: SplitWait) {
  const [first, ...rest] = splitOptions(game, wait);
  if (!first) return enqueue(game, wait.next);
  const skill = wait.next.program;
  const deck = wait.op.kind === "splitDeck";
  game.waitFor({
    seat: seatOf(game, wait.next.self),
    handler: wait,
    title: deck
      ? { kind: "deckOrderPrompt", skill }
      : { kind: "orderCards", skill, count: wait.preview.length },
    preview: game.state.deck.slice(0, wait.preview.length),
    options: deck ? withPass([first, ...rest]) : [first, ...rest],
  });
}
export function resumeSplit(
  game: Resolution,
  wait: SplitWait,
  option: string,
  ids: number[],
) {
  const { next, op, preview } = wait;
  const choices = splitOptions(game, wait);
  if (op.kind === "splitDeck" && option === "pass" && !ids.length)
    return enqueue(game, next);
  const plan = choices.find((c) => c.id === option)?.selection;
  if (
    !plan ||
    ids.length !== preview.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !preview.includes(id))
  )
    throw new Error("分配回答无效");
  const [first, second] = plan.distribution.lanes;
  if (
    plan.distribution.groupBy &&
    ids.some(
      (id, i) => i < first.count !== plan.cards.indexOf(id) < first.count,
    )
  )
    throw new Error("不能拆分同组牌");
  if (op.kind === "splitDeck")
    return resumeAllocation(
      game,
      waitForOrder(
        next,
        [
          { kind: "top", count: first.count },
          { kind: "bottom", count: second.count },
        ],
        preview,
      ),
      ids,
    );
  const split = first.count;
  if (ids.some((id, i) => i < split !== plan.cards.indexOf(id) < split))
    throw new Error("不能混合颜色");
  const instances = ids.map((id) =>
    cardId(requireAt(game.state.deck, preview.indexOf(id), "分配牌堆")),
  );
  enqueue(game, next);
  enqueue(game, {
    ...next,
    locals: [
      ...next.locals,
      { kind: "cards", name: op.first, value: instances.slice(0, split) },
      { kind: "cards", name: op.second, value: instances.slice(split) },
    ],
    remaining: [op.body],
  });
}

function promptDuel(game: Resolution, handler: DuelWait, seat: number) {
  const { next } = handler;
  game.waitFor({
    handler,
    seat,
    options: duelOptions(game.state, seat),
    title: next.card
      ? { kind: "selectCards", card: next.card.kind }
      : { kind: "selectCards", skill: next.program },
  });
}
export function resumeDuel(
  game: Resolution,
  wait: DuelWait,
  seat: number,
  id: number,
) {
  const {
    chosen,
    seats: [a, b],
    next,
    branches,
  } = wait;
  if (!chosen) {
    promptDuel(game, { ...wait, chosen: { seat, id } }, seat === a ? b : a);
    return;
  }
  const cardAt = (owner: number) =>
    fighterAt(game.state.fighters, owner).hand.find(
      (c) => c.id === (owner === seat ? id : chosen.id),
    );
  const from = cardAt(a),
    to = cardAt(b);
  if (!from || !to || from === to) throw new Error("拼点需要双方各一张手牌");
  game.log(
    {
      kind: "duel",
      character: game.characterRef(a),
      opponent: game.characterRef(b),
      first: from,
      second: to,
    },
    [a, b],
  );
  game.remove(a, [from.id]);
  game.remove(b, [to.id]);
  let branch = branches.平;
  if (from.rank > to.rank) branch = branches.赢;
  if (from.rank < to.rank) branch = branches.输;
  enqueue(game, { ...next, remaining: [branch, ...next.remaining] });
}
