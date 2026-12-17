import {
  type Activation,
  type Context,
  任意一名角色,
  其它角色,
  本阶段发动次数,
} from "../../data/dsl";
import type { Program } from "../../data/language/ast";
import type { Allocation, Execution } from "../../data/runtime/program";
import type { Resolution } from "./core";
import { cardId, characterId, moveCards, seatOf, skipPhases } from "./dsl";
import { answer, begin, evaluate, step, waitForOrder } from "./interpreter";
import type { Distribution, DslRun, Seat } from "./types";

export function activationFor(
  program: Program,
  c: Context,
): Activation | undefined {
  if (
    c.事件.种类 !== "选择行动" ||
    c.当前角色 !== c.自己 ||
    c.当前阶段?.名称 !== program.时机
  )
    return;
  if (program.限制 && 本阶段发动次数(c) >= program.限制.每阶段) return;
  const request: Activation = {};
  for (const { input } of program.发动) {
    switch (input.kind) {
      case "character":
        request.目标 = input.pool === "others" ? 其它角色(c) : 任意一名角色(c);
        break;
      case "card":
        request.牌 = {
          区域列表: input.zones,
          数量: 1,
          要求: { 每张: (face) => face.花色 === input.suit },
        };
        break;
      case "pay":
        request.行动点数 = input.cost;
        break;
      case "spend":
        request.行动点数 = {
          最少: input.minimum,
          最多: evaluate(input.maximum, {
            ap: c.获取角色信息(c.自己).行动点数,
            available: c.查询牌(
              { 区域列表: ["牌堆", "弃牌堆"] },
              { 仅计数: true },
            ),
          }),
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
) {
  const start = begin(program, characterId(game, seat), {
    paid: activation.行动点数,
    cards: activation.牌,
    targets: targets.map((t) => characterId(game, t)),
  });
  advanceProgram(game, start);
}

// 先放入父帧，再执行可能压入子帧的领域操作。
function enqueue(game: Resolution, state: Execution) {
  if (state.remaining.length) game.state.stack.push(state);
}
export function advanceProgram(game: Resolution, state: Execution) {
  const seat = seatOf(game, state.self);
  const result = step(state, {
    ap: game.state.fighters[seat].ap,
    available: game.availableCards,
  });
  if (result.kind === "done") return;
  const { next, command } = result;
  const skill = state.program;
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
  enqueue(game, next);
  switch (command.kind) {
    case "skip":
      skipPhases(game, state.self, command.phase);
      break;
    case "move":
      moveCards(game, seat, skill, {
        来源: [command.card],
        去向: {
          区域: "角色牌上方",
          持有者: command.target,
          名称: command.pile,
          朝向: command.face,
        },
      });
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
    case "heal":
      game.heal(seatOf(game, command.target), command.count);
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
  enqueue(game, next);
  moveCards(game, seatOf(game, next.self), next.program, ...moves);
}
