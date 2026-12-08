import type { EffectContext, Payment } from "../../data/dsl";
import { elementCodes } from "../../data/encoding";
import { pass, type Resolution } from "./core";
import { cardId, locations, seatOf } from "./dsl";
import type { Card, DslRun, GameMessage, Seat } from "./types";

interface DecisionRequest {
  提示: GameMessage;
  选择者?: string;
  选项: readonly {
    标识: string;
    标签?: GameMessage;
    候选牌?: readonly string[];
    张数?: number;
    响应牌?: string;
  }[];
  可放弃?: boolean;
  预览?: readonly string[];
}

export const suspended = Symbol("DSL evaluation suspended");

type Operations = Pick<
  EffectContext,
  "抵消伤害" | "取消附着" | "修改判定结果"
> & {
  决定: (request: DecisionRequest) => { 选项: string; 牌: string[] };
  观看牌堆顶: (count: number) => string[];
  整理牌堆: (request: {
    置顶?: readonly string[];
    置底?: readonly string[];
  }) => void;
  记录: (message: DecisionRequest["提示"]) => void;
  支付: (...payments: Payment[]) => void;
  进行判定: (who: string) => string;
  结算伤害: (hit: Parameters<EffectContext["造成伤害"]>[0]) => void;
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
  function face(id: string): Card {
    const card = locations(game)
      .flatMap(({ cards }) => cards)
      .find((card) => cardId(card) === id);
    if (!card) throw new Error(`未知卡牌：${id}`);
    return card;
  }
  return {
    checkpoint: step,
    决定: (request: DecisionRequest) =>
      step(() => {
        const current = frame();
        const options = request.选项.map((option) => ({
          id: option.标识,
          label:
            option.标签 ??
            (option.响应牌 === undefined
              ? ({ kind: "confirmDiscard" } as const)
              : ({ kind: "card", face: face(option.响应牌) } as const)),
          responseCard:
            option.响应牌 === undefined ? undefined : face(option.响应牌).id,
          selection:
            option.候选牌 === undefined
              ? undefined
              : {
                  cards: option.候选牌.map((id) => face(id).id),
                  count: option.张数 ?? 0,
                },
        }));
        game.state.decision = {
          seat:
            request.选择者 === undefined ? seat : seatOf(game, request.选择者),
          title: request.提示,
          options: request.可放弃 ? [...options, pass] : options,
          preview: request.预览?.map(face),
          previewInDeck: true,
          handler: { kind: "dslDecision", run: current },
        };
        throw suspended;
      }),
    观看牌堆顶: (count) =>
      step(() => {
        if (!Number.isSafeInteger(count) || count < 0)
          throw new Error("无效的牌堆预览张数");
        const cards = game.take(Math.min(count, game.availableCards));
        game.returnToDeck(cards, "top");
        return cards.map(cardId);
      }),
    整理牌堆: ({ 置顶 = [], 置底 = [] }) => {
      step(() => {
        const ids = [...置顶, ...置底];
        if (
          new Set(ids).size !== ids.length ||
          ids.some((id) => !state.deck.some((card) => cardId(card) === id))
        )
          throw new Error("牌堆整理包含无效卡牌");
        const picked = new Map(
          state.deck
            .filter((card) => ids.includes(cardId(card)))
            .map((card) => [cardId(card), card]),
        );
        const take = (ids: readonly string[]) =>
          ids.flatMap((id) => {
            const card = picked.get(id);
            return card ? [card] : [];
          });
        state.deck = state.deck.filter((card) => !picked.has(cardId(card)));
        game.returnToDeck(take(置顶), "top");
        game.returnToDeck(take(置底), "bottom");
        return null;
      });
    },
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
    结算伤害: ({ 来源, 目标, 元素, 点数 }) => {
      const previous = cursor;
      step(() => {
        const current = frame();
        state.stack.push(current);
        game.damage({
          source: 来源 === undefined ? undefined : seatOf(game, 来源),
          target: seatOf(game, 目标),
          amount: 点数,
          element: 元素 && elementCodes[元素],
        });
        return null;
      });
      if (
        run &&
        previous === run.results.length - 1 &&
        state.stack.includes(run)
      )
        throw suspended;
    },
    抵消伤害: () => {
      step(() => {
        const index = state.stack
          .map((entry) => entry.kind)
          .lastIndexOf("defend");
        if (run?.event?.种类 !== "伤害结算前" || index < 0)
          throw new Error("当前没有待结算的伤害");
        state.stack.splice(index, 1);
        game.log({ kind: "damagePrevented", skill: run.skill });
        return null;
      });
    },
    取消附着: () => {
      step(() => {
        const index = state.stack
          .map(({ kind }) => kind)
          .lastIndexOf("applyAttachment");
        if (run?.event?.种类 !== "附着元素前" || index < 0)
          throw new Error("当前没有待结算的附着");
        state.stack.splice(index, 1);
        return null;
      });
    },
    修改判定结果: (id) => {
      step(() => {
        const judgment = [...state.stack]
          .reverse()
          .find((entry) => entry.kind === "judgeResult");
        if (judgment?.kind !== "judgeResult")
          throw new Error("当前没有待生效的判定");
        const [replacement] = game.remove(seat, [face(id).id]);
        if (!replacement) throw new Error("替换判定必须使用自己的手牌");
        state.discard.pop();
        state.discard.push(judgment.card);
        judgment.card = replacement;
        game.log({
          kind: "judgmentReplaced",
          skill: frame().skill,
          face: replacement,
        });
        return null;
      });
    },
    记录: (message) => {
      step(() => {
        game.log(message);
        return null;
      });
    },
  };
}
