import type { Allocation, SplitWait } from "@gec/dsl/runtime/program";
import { withPass } from "../actions/options";
import { moveCards } from "../actions/payments";
import type { Resolution } from "../resolution/core";
import { cardId, seatOf } from "../state/zones";
import { type Distribution, requireAt } from "../types";
import { cardGroups, readContext } from "./dsl";
import { answer, waitForOrder } from "./interpreter";

import { enqueue } from "./queue";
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
export function promptSplit(game: Resolution, wait: SplitWait) {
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
