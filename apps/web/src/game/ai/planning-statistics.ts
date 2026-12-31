import type { DecisionMetrics } from "@gec/ai";
import type { BotController } from "@gec/controllers";

// 每个座位单独计时。只保留聚合值和计算分位数所需的耗时。
function bucket() {
  const times: number[] = [];
  const causes = new Map<string, number>();
  let advances = 0,
    iterations = 0,
    fallbacks = 0,
    timeouts = 0;
  return {
    add(ms: number, metrics: DecisionMetrics) {
      times.push(ms);
      advances += metrics.advances;
      iterations += metrics.iterations;
      if (!metrics.fallback) return;
      fallbacks++;
      if (metrics.fallback === "timeout") timeouts++;
      const cause =
        metrics.fallback === "replay" ? metrics.replay : metrics.fallback;
      causes.set(cause, (causes.get(cause) ?? 0) + 1);
    },
    summary() {
      const sorted = times.toSorted((a, b) => a - b);
      const count = sorted.length;
      const median = Math.floor(count / 2);
      const middle = sorted[median];
      const lower = sorted[median - 1];
      return {
        count,
        advances,
        iterations,
        fallbacks,
        timeouts,
        medianMs:
          count % 2 === 0 && lower !== undefined && middle !== undefined
            ? (middle + lower) / 2
            : middle,
        p95Ms: sorted[Math.ceil(count * 0.95) - 1],
        fallbackRate: count ? fallbacks / count : undefined,
        timeoutRate: count ? timeouts / count : undefined,
        causes: Object.fromEntries(causes),
      };
    },
  };
}

export function planningStatistics() {
  const turn = bucket(),
    response = bucket();
  let current: DecisionMetrics | undefined;
  function take() {
    const row = current;
    current = undefined;
    return row;
  }
  return {
    observe(row: DecisionMetrics) {
      current = row;
    },
    measure(bot: BotController): BotController {
      return async (request, signal) => {
        current = undefined;
        const start = performance.now();
        const action = await bot(request, signal);
        signal?.throwIfAborted();
        const row = take();
        if (row) {
          const target = row.timing === "turn" ? turn : response;
          target.add(performance.now() - start, row);
        }
        return action;
      };
    },
    summary: () => ({ turn: turn.summary(), response: response.summary() }),
  };
}
