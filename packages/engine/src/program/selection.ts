import type {
  BranchChoice,
  DiscardCost,
  Execution,
  SelectionRequest,
  SelectionWait,
  TargetWait,
} from "@gec/dsl/runtime/program";
import { selectCards, withPass } from "../actions/options";
import { pay } from "../actions/payments";
import { selectTargets } from "../actions/targets";
import type { Resolution } from "../resolution/core";
import {
  cardId,
  characterId,
  instanceFace,
  scoped,
  seatOf,
} from "../state/zones";
import { fighterAt, hiddenCard, type Seat } from "../types";
import { readContext, targetsFor } from "./dsl";
import { acceptCost, chooseBranch } from "./interpreter";

import { enqueue } from "./queue";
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
export function promptSelection(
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

export function targetCandidates(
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
