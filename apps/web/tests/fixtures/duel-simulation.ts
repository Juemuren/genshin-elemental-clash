import { isDeepStrictEqual } from "node:util";
import type { DecisionRequest } from "@gec/controllers";
import { fighterAt } from "@gec/engine/types";
import { createExecution } from "../../application/execution";

// 固定无起手选牌的组合，避免把起手技能产生的信息当作均匀随机牌。
export function createDuelSimulation() {
  const execution = createExecution(
    "单挑模式",
    {
      座位: [
        { character: "琴", local: true },
        { character: "迪卢克", local: false },
      ],
    },
    { continueAfterElimination: true },
  );

  async function sampleOpening(input: DecisionRequest, simulationSeed: number) {
    const { state } = await execution.engine.start(simulationSeed);
    const self = fighterAt(state.fighters, 0);
    const opponent = fighterAt(state.fighters, 1);
    if (
      state.decision ||
      state.discard.length ||
      state.fighters.some((f) => Object.keys(f.piles).length)
    )
      throw new Error("模拟开局包含额外结算或牌区");

    // 独立开局已洗牌。合并全部牌区再删去已知牌，剩余相对顺序仍是随机的。
    const cards = [...self.hand, ...opponent.hand, ...state.deck];
    const known = new Map(cards.map((card) => [card.id, card]));
    self.hand = input.state.player.hand.map(({ id }) => {
      const card = known.get(id);
      if (!card) throw new Error("起手牌重复或不存在");
      known.delete(id);
      return card;
    });
    const unknown = cards.filter((card) => known.has(card.id));
    opponent.hand = unknown.splice(0, opponent.hand.length);
    state.deck = unknown;
    if (!isDeepStrictEqual(execution.request(state, 0), input))
      throw new Error("仅支持琴先手对迪卢克的首次行动");
    return state;
  }
  return { ...execution, sampleOpening };
}
