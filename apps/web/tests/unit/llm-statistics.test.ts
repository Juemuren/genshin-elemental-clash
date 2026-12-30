import { expect, test } from "vitest";
import {
  type DecisionStat,
  summarize,
} from "../../src/application/ai/llm-statistics";

test("取消不影响延迟与成功率，超时计入，降档预检不算调用", () => {
  const rows: DecisionStat[] = Array.from({ length: 9 }, (_, i) => ({
    seat: 1,
    phase: "play",
    ms: (9 - i) * 100,
    outcome: "success",
    attempts: [
      {
        detail: "focused",
        status: "sent",
        usage: { input: 60, output: 30, thinking: 20, total: 90 },
      },
    ],
  }));
  expect(summarize(rows).usage).toEqual({
    input: 540,
    output: 270,
    thinking: 180,
    total: 810,
  });
  rows.push(
    {
      seat: 1,
      phase: "answer",
      ms: 30000,
      outcome: "timeout",
      attempts: [
        { detail: "full", status: "capacity" },
        { detail: "focused", status: "cached" },
        { detail: "core", status: "sent" },
      ],
    },
    {
      seat: 2,
      phase: "discard",
      ms: 60000,
      outcome: "cancelled",
      attempts: [{ detail: "core", status: "sent" }],
    },
  );
  expect(summarize(rows)).toMatchObject({
    decisions: 10,
    attempted: 10,
    requests: 11,
    success: 9,
    timeout: 1,
    cancelled: 1,
    mean: 3450,
    p90: 900,
    max: 30000,
    downgrades: 2,
    levels: { full: 0, focused: 9, core: 2, minimal: 0 },
    missing: 2,
    usage: { total: undefined },
  });
});
