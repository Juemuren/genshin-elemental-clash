import { expect, test } from "vitest";
import { decideIdle } from "../../src/ai/idle";

test("强制回答按选项顺序选牌，允许放弃时优先放弃", () => {
  const option = {
    id: "required",
    label: { kind: "confirmCardSelection" } as const,
    selection: { cards: [7, 3, 9], count: 2 },
  };
  const pass = { id: "pass", label: { kind: "pass" } as const };
  const prompt = {
    kind: "answer" as const,
    title: option.label,
    preview: [],
  };
  expect(decideIdle({ prompt: { ...prompt, options: [option] } })).toEqual({
    kind: "answer",
    option: "required",
    cards: [7, 3],
  });
  expect(
    decideIdle({
      prompt: { ...prompt, options: [option, pass] },
    }),
  ).toEqual({ kind: "answer", option: "pass", cards: [] });
});
