import type { DecisionRequest } from "@gec/controllers";
export type FallbackReason = "timeout" | "invalid" | "failed";

import type { Generation, Usage } from "./model";
import type { Detail } from "./prompt";

export type Outcome =
  | "success"
  | "forced"
  | "unavailable"
  | "cancelled"
  | FallbackReason;
export type Attempt = {
  detail: Detail;
  historyCount?: number;
  status: "capacity" | "cached" | "overflow" | "sent";
  usage?: Usage;
  debug?: Generation & { response?: string; error?: string };
};
export interface DecisionStat {
  seat: number;
  phase: DecisionRequest["prompt"]["kind"];
  model?: string;
  ms: number;
  outcome: Outcome;
  attempts: Attempt[];
}
export interface LlmStatistics {
  seats: number[];
  rows: DecisionStat[];
}

export function calls(row: DecisionStat) {
  return row.attempts.filter(
    (a) => a.status === "sent" || a.status === "overflow",
  );
}

// 某次请求缺少用量时，不能把其余请求的小计当作总量。思考已包含在输出中。
export function usageOf(requests: Attempt[]): Usage {
  function sum(key: keyof Usage) {
    if (!requests.length) return;
    let total = 0;
    for (const request of requests) {
      const value = request.usage?.[key];
      if (value === undefined) return;
      total += value;
    }
    return total;
  }
  return {
    input: sum("input"),
    cachedInput: sum("cachedInput"),
    output: sum("output"),
    thinking: sum("thinking"),
    total: sum("total"),
  };
}

export function summarize(rows: DecisionStat[]) {
  const completed = rows.filter((r) => r.outcome !== "cancelled");
  const times = completed.map((r) => r.ms).sort((a, b) => a - b);
  const requests = rows.flatMap(calls);
  const count = (outcome: Outcome) =>
    rows.filter((r) => r.outcome === outcome).length;
  const attempted = completed.filter((r) => calls(r).length > 0).length;
  const levels: Record<Detail, number> = {
    full: 0,
    focused: 0,
    core: 0,
    minimal: 0,
  };
  for (const request of requests) levels[request.detail]++;
  return {
    decisions: completed.length,
    requests: requests.length,
    forced: count("forced"),
    cancelled: count("cancelled"),
    success: count("success"),
    attempted,
    timeout: count("timeout"),
    invalid: count("invalid"),
    failed: count("failed"),
    unavailable: count("unavailable"),
    mean: times.length
      ? times.reduce((a, b) => a + b, 0) / times.length
      : undefined,
    p90: times[Math.ceil(times.length * 0.9) - 1],
    max: times.at(-1),
    levels,
    downgrades: rows.reduce(
      (n, row) =>
        n + Math.max(0, new Set(row.attempts.map((a) => a.detail)).size - 1),
      0,
    ),
    usage: usageOf(requests),
    missing: requests.filter((a) => a.usage?.total === undefined).length,
  };
}
