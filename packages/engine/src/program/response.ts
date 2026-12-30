import {
  type JudgmentWait,
  localSchema,
  type ResponseWait,
} from "@gec/dsl/runtime/program";
import { selectCards, withPass } from "../actions/options";
import { payMaterials } from "../actions/payments";
import { cardConversions, convertedCard } from "../actions/skill-offers";
import type { Resolution } from "../resolution/core";
import { requireCardRule } from "../rules/rules";
import { removeForUse, removeFromHand } from "../state/cards";
import { cardId, seatOf } from "../state/zones";
import {
  type Card,
  type DuelWait,
  duelOptions,
  fighterAt,
  requireAt,
} from "../types";
import { accepts, cardRestricted, readContext } from "./dsl";

import { enqueue } from "./queue";

function requestAt(game: Resolution, wait: ResponseWait) {
  const site = game.rules.requests?.[wait.position];
  if (
    !site ||
    typeof wait.position !== "string" ||
    wait.version !== site.version ||
    site.program !== wait.next.program ||
    site.card !== !!wait.next.card ||
    site.op.position !== wait.position
  )
    throw new Error("打出请求位置或版本无效");
  const locals = localSchema.array().parse(wait.next.locals);
  const slots = new Map(locals.map((local) => [local.name, local.kind]));
  if (
    slots.size !== locals.length ||
    site.slots.some(([name, kind]) => slots.get(name) !== kind)
  )
    throw new Error("打出请求绑定无效");
  return site.op;
}
function responses(
  game: Resolution,
  wait: ResponseWait,
  op: ReturnType<typeof requestAt>,
) {
  const { first, next } = wait;
  const target = seatOf(game, first);
  const event = { 种类: "请求打出手牌", 角色: first, 来源: next.self } as const;
  const context = readContext(game, seatOf(game, next.self), event);
  const candidates = fighterAt(game.state.fighters, target).hand.filter(
    (card) =>
      accepts(op.requirement, context.获取卡牌信息(cardId(card))) &&
      !cardRestricted(game, target, card.kind, "打出"),
  );
  const conversions = game.skillIds(target).flatMap((skill) =>
    cardConversions(game, target, skill, "打出").flatMap(
      ({ cards, count, as }) => {
        if (cardRestricted(game, target, as, "打出")) return [];
        const virtual = convertedCard(game, cards.slice(0, count), as);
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
  wait: ResponseWait,
  op: ReturnType<typeof requestAt>,
) {
  const { first, second, next } = wait;
  enqueue(game, next);
  enqueue(game, {
    ...next,
    remaining: [structuredClone(op.stop.body)],
    locals: [
      ...next.locals,
      { kind: "character", name: op.stop.stopped, value: first },
      { kind: "character", name: op.stop.other, value: second },
    ],
  });
}
export function promptResponse(game: Resolution, wait: ResponseWait) {
  const op = requestAt(game, wait);
  const seat = seatOf(game, wait.first);
  if (!game.canUseCards(seat)) return stopResponses(game, wait, op);
  const { candidates, conversions } = responses(game, wait, op);
  if (
    !candidates.length &&
    !conversions.length &&
    !game.rules.mode.concealResponses
  )
    return stopResponses(game, wait, op);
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
  const op = requestAt(game, wait);
  if (option === "pass" && !ids.length) return stopResponses(game, wait, op);
  const { first, next } = wait;
  const seat = seatOf(game, first);
  if (!game.canUseCards(seat)) throw new Error("无法打出手牌");
  const { candidates, conversions } = responses(game, wait, op);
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
    game.logConversion(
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
    removeForUse(game, seat, face.id);
    game.log(
      { kind: "playedResponse", character: game.characterRef(seat), face },
      [seat, seatOf(game, next.self)],
    );
  }
  if (op.success.kind === "continue") return enqueue(game, next);
  const [firstArg, secondArg] = op.success.args;
  game.push({ ...wait, first: wait[firstArg], second: wait[secondArg] });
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
export function promptDuel(game: Resolution, handler: DuelWait, seat: number) {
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
  removeFromHand(game, a, [from.id]);
  removeFromHand(game, b, [to.id]);
  let branch = branches.平;
  if (from.rank > to.rank) branch = branches.赢;
  if (from.rank < to.rank) branch = branches.输;
  enqueue(game, { ...next, remaining: [branch, ...next.remaining] });
}
