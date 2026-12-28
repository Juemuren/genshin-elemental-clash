import { expect, test } from "vitest";
import { type SearchDomain, searchMcts } from "../../ai/mcts";

// 安全路线得 0.25，冒险路线由下一位行动者选择胜负。
function game(next: number): SearchDomain<string, string> {
  return {
    sample: () => "",
    observe(state) {
      if (state === "safe" || state.length > 4) return;
      return {
        key: state,
        seat: state ? next : 0,
        moves: (state ? ["win", "lose"] : ["risk", "safe"]).map((action) => ({
          key: action,
          action,
        })),
      };
    },
    advance: (state, action) => state + action,
    evaluate(state) {
      const payoffs: Record<string, number> = {
        safe: 0.25,
        riskwin: 1,
        risklose: -1,
      };
      const value = payoffs[state] ?? 0;
      return (seat) => (seat === 0 ? value : -value);
    },
  };
}
const budget = { iterations: 128, depth: 4 };

test.each([
  [0, "risk"],
  [1, "safe"],
] as const)("按后续行动者 %i 的利益搜索", async (next, expected) => {
  const result = await searchMcts(game(next), budget);
  expect(result.action).toBe(expected);
  expect(result.maxDepth).toBe(2);
  expect(result.moves.reduce((sum, m) => sum + m.visits, 0)).toBe(
    budget.iterations,
  );
});

test("默认模拟受总深度约束，模拟动作不计入树深", async () => {
  const domain = game(0);
  domain.rollout = (state) => (state === "risk" ? "win" : undefined);
  const one = { iterations: 1, depth: 1 };
  expect((await searchMcts(domain, one)).moves[0]?.mean).toBe(0);
  const result = await searchMcts(domain, { ...one, depth: 2 });
  expect(result.maxDepth).toBe(1);
  expect(result.moves[0]?.mean).toBe(1);
});

test("超时不计入半条路径，主动取消向外传播", async () => {
  const domain = game(0);
  let steps = 0;
  domain.advance = (state, action) => {
    steps++;
    return state + action;
  };
  const result = await searchMcts(domain, {
    ...budget,
    expired: () => steps >= 2,
  });
  expect(result.iterations).toBe(1);
  expect(result.action).toBe("risk");
  const controller = new AbortController();
  domain.advance = () => {
    controller.abort();
    return "safe";
  };
  await expect(
    searchMcts(domain, { ...budget, signal: controller.signal }),
  ).rejects.toMatchObject({ name: "AbortError" });
});

test("禁止将不同的根请求合并统计", async () => {
  const domain = game(1);
  domain.sample = (i) => (i ? "risk" : "");
  await expect(searchMcts(domain, budget)).rejects.toThrow("根节点");
});

test("相同操作产生不同可见结果时分别扩展，根节点汇总两种收益", async () => {
  const result = await searchMcts(
    {
      sample: (i) => ({ face: i % 2, depth: 0 }),
      observe: ({ face, depth }) => {
        if (depth === 2) return;
        const key = depth ? String(face) : "draw";
        return { key, seat: 0, moves: [{ key, action: key }] };
      },
      advance: (state) => ({ ...state, depth: state.depth + 1 }),
      evaluate:
        ({ face }) =>
        () =>
          face ? 1 : -1,
    },
    budget,
  );
  expect(result.moves).toEqual([
    { key: "draw", action: "draw", visits: 128, mean: 0 },
  ]);
});
