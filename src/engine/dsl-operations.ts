import type { DamageRequest, DamageResult, Payment } from "../../data/dsl";
import { elementCodes } from "../../data/encoding";
import { type Resolution, withPass } from "./core";
import { cardId, locations, seatOf } from "./dsl";
import type { Journal } from "./journal";
import { isAttack } from "./rules";
import type { Card, GameMessage, Seat, Selection } from "./types";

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

type Operations = {
  决定: (request: DecisionRequest) => { 选项: string; 牌: string[] };
  观看牌堆顶: (count: number, requireFull?: boolean) => string[];
  支付: (...payments: Payment[]) => void;
  进行判定: (who: string) => string;
  结算伤害: (hit: DamageRequest) => void;
  记录伤害: (hit: DamageRequest) => DamageResult;
  结算: (args: readonly unknown[], operation: () => void) => void;
};

export function interactiveOperations(
  game: Resolution,
  seat: Seat,
  journal: Journal,
  pay: Operations["支付"],
): Operations {
  const { state } = game;
  const { run } = journal;
  const frame = () => {
    if (!run) throw new Error("交互操作需要技能结算上下文");
    return run;
  };
  function settle(args: readonly unknown[], operation: () => void) {
    let pause = false;
    journal.step("settle", args, () => {
      const first = state.stack.length;
      operation();
      if (run && state.stack.length > first) {
        state.stack.splice(first, 0, run);
        pause = true;
      }
      return null;
    });
    if (pause) journal.suspend();
  }
  function face(id: string): Card {
    const card = locations(game)
      .flatMap(({ cards }) => cards)
      .find((card) => cardId(card) === id);
    if (!card) throw new Error(`未知卡牌：${id}`);
    return card;
  }
  return {
    结算: settle,
    决定: (request: DecisionRequest) =>
      journal.step("answer", [request], (key) => {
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
          handler: {
            kind: "dslDecision",
            continuation: { kind: "answer", key, run: current },
          },
        };
        return journal.suspend();
      }),
    观看牌堆顶: (count, requireFull = false) =>
      journal.step("preview", [count, requireFull], () => {
        if (!Number.isSafeInteger(count) || count < 0)
          throw new Error("无效的牌堆预览张数");
        const cards = game.take(
          requireFull ? count : Math.min(count, game.availableCards),
        );
        game.returnToDeck(cards, "top");
        return cards.map(cardId);
      }),
    支付: (...payments) => {
      journal.step("payment", payments, () => {
        pay(...payments);
        return null;
      });
    },
    进行判定: (who) =>
      journal.step("judgment", [who], (key) => {
        const current = frame();
        const target = seatOf(game, who);
        game.judge(1, {
          seat: target,
          target,
          skill: current.skill,
          continuation: { kind: "judgment", key, run: current },
        });
        return journal.suspend();
      }),
    结算伤害: ({ 来源, 目标, 元素, 点数 }) =>
      settle(["damage", 来源, 目标, 元素, 点数], () => {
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
      journal.step("damage", [来源, 目标, 元素, 点数], (key) => {
        const current = frame();
        state.damageSerial = (state.damageSerial ?? 0) + 1;
        const receipt = state.damageSerial;
        state.stack.push({
          kind: "damageReceipt",
          receipt,
          continuation: { kind: "damage", key, run: current },
        });
        game.damage({
          source: 来源 === undefined ? undefined : seatOf(game, 来源),
          target: seatOf(game, 目标),
          element: 元素 && elementCodes[元素],
          amount: 点数,
          receipt,
        });
        return journal.suspend();
      }),
  };
}
