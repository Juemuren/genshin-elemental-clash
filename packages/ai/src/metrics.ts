import type { ModeSimulation } from "@gec/content/mode-simulation";
import type { DecisionRequest } from "@gec/controllers";

export type ReplayResult =
  | "none"
  | "previous"
  | "publicPlay"
  | "missingHistory"
  | "missingSample"
  | "ambiguous"
  | "mismatch"
  | "depth";
export interface DecisionMetrics {
  timing: "turn" | "response";
  replay: ReplayResult;
  advances: number;
  iterations: number;
  fallback?: "replay" | "sample" | "limit" | "timeout" | "error";
}
export type ObserveDecision = (metrics: Readonly<DecisionMetrics>) => void;

export function metricsFor(input: DecisionRequest): DecisionMetrics {
  return {
    timing: input.state.turn === input.state.seat ? "turn" : "response",
    replay: input.prompt.kind === "answer" ? "missingHistory" : "none",
    advances: 0,
    iterations: 0,
  };
}

// 只包装本次决策使用的模拟器，跨询问保留的起点不持有计数器。
export function counted(
  rules: ModeSimulation,
  metrics: DecisionMetrics,
): ModeSimulation {
  return {
    ...rules,
    advance(state, action) {
      metrics.advances++;
      return rules.advance(state, action);
    },
  };
}
