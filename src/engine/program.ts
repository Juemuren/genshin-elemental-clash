import {
  type Activation,
  type Context,
  type Event,
  本阶段发动次数,
} from "../../data/dsl";
import { elementCodes } from "../../data/encoding";
import type { Predicate, Program } from "../../data/language/ast";
import type {
  Allocation,
  BranchChoice,
  DiscardCost,
  Execution,
} from "../../data/runtime/program";
import { applyAttribute } from "./attributes";
import type { Resolution } from "./core";
import {
  cardId,
  characterId,
  moveCards,
  pay,
  seatOf,
  setTurnDistance,
  skipPhases,
} from "./dsl";
import { visionElement } from "./dsl-skills";
import {
  acceptCost,
  answer,
  begin,
  chooseBranch,
  evaluate,
  step,
  waitForOrder,
} from "./interpreter";
import { selectTargets } from "./targets";
import type { Distribution, DslRun, Seat } from "./types";

export function listens(timing: Program["时机"], event: Event) {
  switch (timing) {
    case "进入开始阶段":
      return event.种类 === "进入阶段" && event.阶段 === "开始阶段";
    case "进入结束阶段":
      return event.种类 === "进入阶段" && event.阶段 === "结束阶段";
    case "指定或成为攻击牌目标后":
      return event.种类 === "指定攻击牌目标后";
    case "出牌阶段":
    case "摸牌阶段":
      return event.种类 === "选择行动";
    case "出牌阶段使用手牌后":
      return event.种类 === "使用手牌后";
    case "受到有来源伤害前":
      return event.种类 === "伤害结算前";
    default:
      return timing satisfies never;
  }
}

function activationFacts(c: Context) {
  const self = c.获取角色信息(c.自己);
  return {
    hp: self.生命点数,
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
    case "exists":
      if (event.种类 !== "使用手牌后") return false;
      return !!event.上一张牌 && matches(p.body, c, event);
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
    case "进入阶段":
      if (event.角色 !== c.自己) return;
      break;
    case "指定攻击牌目标后":
      if (event.来源 !== c.自己 && event.目标 !== c.自己) return;
      break;
    case "选择行动":
      if (c.当前角色 !== c.自己 || c.当前阶段?.名称 !== program.时机) return;
      break;
    case "使用手牌后":
      if (event.角色 !== c.自己 || c.当前阶段?.名称 !== "出牌阶段") return;
      break;
    case "伤害结算前":
      if (event.角色 !== c.自己 || !event.来源) return;
      break;
    default:
      return;
  }
  if (program.条件 && !matches(program.条件, c, event)) return;
  if (program.限制 && 本阶段发动次数(c) >= program.限制.每阶段) return;
  const request: Activation = {};
  for (const { input } of program.发动) {
    switch (input.kind) {
      case "character":
        request.目标 = selectTargets(
          (
            {
              others: { 范围: "其它角色", 数量: 1 },
              living: { 范围: "存活角色", 数量: 1 },
              attackRange: { 范围: "其它角色", 距离: "攻击范围内", 数量: 1 },
            } as const
          )[input.pool],
          c,
        );
        break;
      case "cards": {
        const owner =
          "owner" in input.range && input.range.owner.kind === "source"
            ? event.种类 === "伤害结算前"
              ? event.来源
              : undefined
            : c.自己;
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
          ? evaluate(input.maximum, activationFacts(c))
          : c.查询牌(range, { 仅计数: true });
        if (maximum < input.minimum) return;
        request.牌 = {
          ...range,
          数量:
            input.maximum?.kind === "literal" && maximum === input.minimum
              ? maximum
              : { 最少: input.minimum, 最多: maximum },
          ...(input.discard ? { 去向: "弃牌堆" as const } : {}),
        };
        break;
      }
      case "card":
        request.牌 = {
          区域列表: input.zones,
          数量: 1,
          要求: { 每张: { 花色: input.suit } },
        };
        break;
      case "pay":
        request.行动点数 = input.cost;
        break;
      case "spend":
        request.行动点数 = {
          最少: input.minimum,
          最多: evaluate(input.maximum, activationFacts(c)),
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
  activation: NonNullable<DslRun["activation"]>,
  event?: Event,
) {
  const start = begin(program, characterId(game, seat), {
    source: event?.种类 === "伤害结算前" ? event.来源 : undefined,
    paid: activation.行动点数,
    cards: activation.牌,
    targets: targets.map((t) => characterId(game, t)),
  });
  advanceProgram(game, start);
}

// 子结算开始前保存父帧。同步移牌只登记后续通知，先完成当前指令序列。
function enqueue(game: Resolution, state: Execution) {
  if (state.remaining.length) game.state.stack.push(state);
}
export function advanceProgram(game: Resolution, state: Execution) {
  const seat = seatOf(game, state.self);
  const result = step(state, {
    hp: game.state.fighters[seat].hp,
    ap: game.state.fighters[seat].ap,
    available: game.availableCards,
    playDamage: game.state.playDamage?.[seat] ?? 0,
  });
  if (result.kind === "done") return;
  const { next, command } = result;
  const skill = state.program;
  if (command.kind === "choose") {
    const who = seatOf(game, command.chooser);
    const options = command.options.filter(
      (branch) => branch.discard <= game.state.fighters[who].hand.length,
    );
    const [first, ...rest] = options.map(({ label }, i) => ({
      id: String(i),
      label: { kind: "effectOption" as const, option: label },
    }));
    if (!first) throw new Error("选择缺少合法分支");
    game.state.decision = {
      seat: who,
      title: { kind: "chooseEffectOption" },
      handler: { kind: "branchChoice", next, options },
      options: [first, ...rest],
    };
    return;
  }
  if (command.kind === "preview") {
    const preview = game.take(command.count);
    if (game.state.result) return;
    game.returnToDeck(preview, "top");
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
    game.state.decision = {
      seat,
      title: { kind: "orderCards", skill, count: command.count },
      preview,
      handler: waitForOrder(next, command.lanes, ids),
      options: [
        {
          id: "confirm",
          label: { kind: "confirmOrder" },
          selection: {
            count: command.count,
            cards: ids,
            distribution: { source: "top", lanes },
          },
        },
      ],
    };
    return;
  }
  if (command.kind !== "gain" && command.kind !== "move") enqueue(game, next);
  switch (command.kind) {
    case "gain":
      moveCards(game, seat, skill, {
        来源: command.cards,
        去向: { 区域: "手牌区", 持有者: command.target },
      });
      enqueue(game, next);
      break;
    case "reduceDamage": {
      const parent = [...game.state.stack]
        .reverse()
        .find((frame) => frame.kind === "defend");
      if (parent?.kind !== "defend" || parent.hit.target !== seat)
        throw new Error("缺少对应的伤害帧");
      parent.hit.amount = Math.max(0, parent.hit.amount - command.count);
      break;
    }
    case "damage": {
      const target = seatOf(game, command.target);
      if (!game.state.fighters[target].dead && command.count > 0)
        game.damage({
          source: seatOf(game, command.source),
          target,
          amount: command.count,
          element:
            command.element === "神之眼"
              ? visionElement(game, seatOf(game, command.source))
              : command.element && elementCodes[command.element],
        });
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
      game.log({ kind: "skillDraw", skill, count: command.count }, [
        seat,
        target,
      ]);
      game.draw(target, command.count);
      break;
    }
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
  const top = game.state.deck.slice(0, waiting.preview.length);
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
    game.state.fighters[seat].hand.map((c) => c.id),
  );
  if (!result) throw new Error("未校验的分支选择");
  if (result.kind === "resolving") {
    enqueue(game, result);
    return;
  }
  game.state.decision = {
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
  };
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
    const face = game.state.fighters[seat].hand.find((c) => c.id === id);
    if (!face) throw new Error("选择的手牌已移区");
    return cardId(face);
  });
  pay(game, seat, { 种类: "弃置牌", 牌: ids });
  enqueue(game, next);
}
