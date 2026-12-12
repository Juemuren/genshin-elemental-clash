import type { DamageRequest, DamageResult, Payment } from "../../data/dsl";
import { elementCodes } from "../../data/encoding";
import { type Resolution, withPass } from "./core";
import { cardId, locations, seatOf } from "./dsl";
import { isAttack } from "./rules";
import type { Card, DslRun, GameMessage, Seat, Selection } from "./types";

interface DecisionRequest {
  提示: GameMessage;
  选择者?: string;
  选项: readonly ({
    标识: string;
    候选牌?: readonly string[];
    张数?: number;
    分配?: Selection["distribution"];
    目标座位?: Seat[];
  } & (
    | { 标签: GameMessage; 响应牌?: never }
    | { 标签?: never; 响应牌: string }
  ))[];
  可放弃?: boolean;
  预览?: readonly string[];
  隐藏?: readonly string[];
}

export const suspended = Symbol("DSL evaluation suspended");

type Operations = {
  决定: (request: DecisionRequest) => { 选项: string; 牌: string[] };
  观看牌堆顶: (count: number, requireFull?: boolean) => string[];
  支付: (...payments: Payment[]) => void;
  进行判定: (who: string) => string;
  结算伤害: (hit: DamageRequest) => void;
  记录伤害: (hit: DamageRequest) => DamageResult;
  结算: (operation: () => void) => void;
};

export function interactiveOperations(
  game: Resolution,
  seat: Seat,
  run: DslRun | undefined,
  pay: Operations["支付"],
): Operations & {
  checkpoint: <T extends DslRun["results"][number]>(operation: () => T) => T;
} {
  const { state } = game;
  let cursor = 0;
  const step = <T extends DslRun["results"][number]>(operation: () => T): T => {
    if (!run) return operation();
    const index = cursor++;
    if (index < run.results.length) return run.results[index] as T;
    const result = operation();
    run.results.push(result);
    return result;
  };
  const frame = () => {
    if (!run) throw new Error("交互操作需要技能结算上下文");
    return run;
  };
  function settle(operation: () => void) {
    const previous = cursor;
    step(() => {
      const first = state.stack.length;
      operation();
      if (run && state.stack.length > first) state.stack.splice(first, 0, run);
      return null;
    });
    if (run && previous === run.results.length - 1 && state.stack.includes(run))
      throw suspended;
  }
  function face(id: string): Card {
    const card = locations(game)
      .flatMap(({ cards }) => cards)
      .find((card) => cardId(card) === id);
    if (!card) throw new Error(`未知卡牌：${id}`);
    return card;
  }
  return {
    checkpoint: step,
    结算: settle,
    决定: (request: DecisionRequest) =>
      step(() => {
        const current = frame();
        const options = request.选项.map((option) => ({
          id: option.标识,
          label:
            option.响应牌 === undefined
              ? option.标签
              : ({ kind: "card", face: face(option.响应牌) } as const),
          targets: option.目标座位,
          responseCard:
            option.响应牌 === undefined ? undefined : face(option.响应牌).id,
          selection:
            option.候选牌 === undefined
              ? undefined
              : {
                  cards: option.候选牌.map((id) => face(id).id),
                  count: option.张数 ?? 0,
                  distribution: option.分配,
                },
        }));
        const [first, ...rest] = options;
        if (!request.可放弃 && !first)
          throw new Error("强制询问必须提供至少一个选项");
        game.state.decision = {
          seat:
            request.选择者 === undefined ? seat : seatOf(game, request.选择者),
          title: request.提示,
          options: request.可放弃 ? withPass(options) : [first, ...rest],
          preview: request.预览?.map((id) => {
            const card = face(id);
            return request.隐藏?.includes(id)
              ? { id: card.id, kind: "", suit: "", rank: 0, faceDown: true }
              : card;
          }),
          previewInDeck: true,
          handler: { kind: "dslDecision", run: current },
        };
        throw suspended;
      }),
    观看牌堆顶: (count, requireFull = false) =>
      step(() => {
        if (!Number.isSafeInteger(count) || count < 0)
          throw new Error("无效的牌堆预览张数");
        const cards = game.take(
          requireFull ? count : Math.min(count, game.availableCards),
        );
        game.returnToDeck(cards, "top");
        return cards.map(cardId);
      }),
    支付: (...payments) => {
      step(() => {
        pay(...payments);
        return null;
      });
    },
    进行判定: (who) =>
      step(() => {
        const current = frame();
        const target = seatOf(game, who);
        game.judge(1, {
          seat: target,
          target,
          skill: current.skill,
          dslRun: current,
        });
        throw suspended;
      }),
    结算伤害: ({ 来源, 目标, 元素, 点数 }) =>
      settle(() => {
        const current = frame();
        const hit = {
          source: 来源 === undefined ? undefined : seatOf(game, 来源),
          target: seatOf(game, 目标),
          amount: 点数,
          card: current.card,
          element: 元素 && elementCodes[元素],
        };
        if (current.card && isAttack(game.rules.cards[current.card.kind]))
          game.attack(hit);
        else game.damage(hit);
      }),
    记录伤害: ({ 来源, 目标, 元素, 点数 }) =>
      step(() => {
        const current = frame();
        state.damageSerial = (state.damageSerial ?? 0) + 1;
        const receipt = state.damageSerial;
        state.stack.push({ kind: "damageReceipt", receipt, run: current });
        game.damage({
          source: 来源 === undefined ? undefined : seatOf(game, 来源),
          target: seatOf(game, 目标),
          element: 元素 && elementCodes[元素],
          amount: 点数,
          receipt,
        });
        throw suspended;
      }) as DamageResult,
  };
}
