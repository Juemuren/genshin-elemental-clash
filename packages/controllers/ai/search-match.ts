import { isLegal } from "@gec/engine/core";
import type { Action } from "@gec/engine/types";
import type { DecisionRequest } from "../types";
import { basicAction, decideBasic } from "./basic";
import { decisionContext } from "./decision";
import {
  type SearchBudget,
  type SearchDomain,
  type SearchMove,
  searchMcts,
} from "./mcts";

export interface MatchSimulation<S>
  extends Pick<SearchDomain<S, Action>, "advance" | "evaluate"> {
  sample(
    input: DecisionRequest,
    iteration: number,
    signal?: AbortSignal,
  ): S | Promise<S>;
  /** 只投影当前行动者的视角，终局返回 undefined。 */
  request(state: S): DecisionRequest | undefined;
  candidates?(
    input: DecisionRequest,
    depth: number,
  ): readonly SearchMove<Action>[];
}

// 保留基础策略和首组合法选牌，再轮换起点，限制每个选项的组合数。
export function searchCandidates(input: DecisionRequest) {
  const context = decisionContext(input);
  const basic = basicAction(context);
  const offers = context.candidates;
  const moves = new Map<string, SearchMove<Action>>();
  function add(action: Action, prior: number) {
    const key = JSON.stringify(action);
    if (!moves.has(key) && isLegal(offers, action))
      moves.set(key, { key, action, prior });
  }
  add(basic, 2);
  for (const { action, selection } of offers) {
    if (selection && "cards" in action) {
      const { cards, count, distribution } = selection;
      add({ ...action, cards: cards.slice(0, count) }, 1);
      if (!distribution && count > 0 && count < cards.length) {
        const limit = Math.min(8, cards.length);
        for (let i = 1; i < limit; i++) {
          const start = Math.floor((i * cards.length) / limit);
          const group = cards.slice(start, start + count);
          group.push(...cards.slice(0, count - group.length));
          add({ ...action, cards: group }, 1);
        }
      }
    } else add(action, 1);
  }
  return [...moves.values()];
}

export async function searchMatch<S>(
  input: DecisionRequest,
  simulation: MatchSimulation<S>,
  budget: SearchBudget,
) {
  const root = JSON.stringify(input);
  const result = await searchMcts<S, Action>(
    {
      sample: (i, signal) => simulation.sample(input, i, signal),
      observe(state, depth) {
        const current = simulation.request(state);
        if (!current) return;
        const key = JSON.stringify(current);
        if (!depth && key !== root)
          throw new Error("模拟根请求与当前决策不一致");
        return {
          seat: current.state.seat,
          key,
          moves: (simulation.candidates ?? searchCandidates)(current, depth),
        };
      },
      advance: (state, action, signal) =>
        simulation.advance(state, action, signal),
      rollout(state) {
        const current = simulation.request(state);
        return current ? decideBasic(current) : undefined;
      },
      evaluate: (state, signal) => simulation.evaluate(state, signal),
    },
    budget,
  );
  const action = result.action ?? decideBasic(input);
  if (!isLegal(input.offers, action)) throw new Error("搜索产生非法操作");
  return { ...result, action };
}
