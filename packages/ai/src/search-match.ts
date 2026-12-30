import type { DecisionRequest } from "@gec/controllers";
import { isLegal } from "@gec/engine/core";
import type { Action } from "@gec/engine/types";
import { basicAction, decideBasic } from "./basic";
import { decisionContext } from "./decision";
import {
  type SearchBudget,
  type SearchDomain,
  type SearchMove,
  searchMcts,
} from "./mcts";
import { selectionGroups, selectionOrder } from "./selection";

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

// 保留基础策略偏好的完整操作，各组候选仍需通过引擎校验。
export function searchCandidates(input: DecisionRequest) {
  const context = decisionContext(input);
  const offers = context.candidates;
  const order = selectionOrder(input);
  const basic = basicAction(context, offers, order);
  const moves = new Map<string, SearchMove<Action>>();
  function add(action: Action, prior: number) {
    const key = JSON.stringify(action);
    if (!moves.has(key) && isLegal(offers, action))
      moves.set(key, { key, action, prior });
  }
  add(basic, 2);
  for (const { action, selection } of offers) {
    if (selection && "cards" in action) {
      for (const cards of selectionGroups(
        selection,
        order,
        action.kind === "skill" && !!action.当作,
      ))
        add({ ...action, cards }, 1);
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
