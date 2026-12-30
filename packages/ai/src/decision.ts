import type { ModeSimulation } from "@gec/content/mode-simulation";
import { targetGoal } from "@gec/content/mode-view";
import type { DecisionRequest } from "@gec/controllers";

export type SimulationFactory = (
  request: DecisionRequest,
  seed: number,
) => ModeSimulation | undefined;
export type DecisionContext = ReturnType<typeof decisionContext>;

// 请求保留为可序列化数据。各策略在本地按需查询目标或调用注入的采样器。
export function decisionContext(
  request: DecisionRequest,
  simulate?: SimulationFactory,
) {
  return {
    request,
    target: (seat: number) => targetGoal(request.state, seat),
    sample: (seed: number) => simulate?.(request, seed),
    get candidates() {
      // 主动议和被拒后会回到原来的决策，反复发起无法推进对局。
      return request.offers.filter(
        ({ action }) =>
          action.kind !== "surrender" &&
          !(action.kind === "mode" && action.option === "offerTruce"),
      );
    },
  };
}
