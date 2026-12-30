import { decideBasic, decideIdle } from "@gec/ai";
import { createModeMatch } from "@gec/content/mode-match";
import type { DecisionRequest } from "@gec/controllers";
import { expect, test } from "vitest";
import { createMatch } from "../../../src/application/match/session";
import { playerState } from "../../../src/application/match/view";

const bot = { character: "琴", local: false };
const opponent = { character: "迪卢克", local: false };

test.each([1, 17, 42])(
  "基础人机可以在引擎校验下完成单挑（种子 %i）",
  async (seed) => {
    const setup = { 座位: [bot, { ...opponent, local: true }] };
    const match = createMatch("单挑模式", setup, { 0: decideBasic });
    const raw = createModeMatch("单挑模式", setup);
    let { state } = await match.start(seed);
    for (let step = 0; !state.result && step < 200; step++) {
      const options = raw.actionsAt(state, 1);
      if (!options.prompt) throw new Error("未交还决策权");
      const action = decideBasic({
        ...options,
        state: playerState("单挑模式", match, state, {
          kind: "private",
          seat: 1,
        }),
      });
      const result = await match.dispatch(state, action, 1);
      if (!result.ok) throw new Error("非法操作");
      state = result.state;
    }
    expect(state.result).toBeDefined();
    expect(state.fighters.some((f) => f.dead)).toBe(true);
  },
);

async function snapshot() {
  let snapshot: DecisionRequest | undefined;
  await createMatch(
    "单挑模式",
    { 座位: [bot, { ...opponent, local: true }] },
    {
      0: (request) => {
        snapshot ??= request;
        return decideIdle(request);
      },
    },
  ).start(42);
  if (!snapshot) throw new Error("没有决策请求");
  return snapshot;
}

test("强制回答时取足不同的候选牌，保留原候选顺序", async () => {
  const request = await snapshot();
  const selection = { cards: [7, 3, 9], count: 2 };
  const action = decideBasic({
    ...request,
    prompt: {
      kind: "answer",
      title: { kind: "selectCards" },
      preview: [],
      options: [{ id: "选择", label: { kind: "selectCards" }, selection }],
    },
  });
  expect(action).toMatchObject({ kind: "answer", option: "选择" });
  if (action.kind !== "answer") throw new Error("没有回答");
  expect(selection.cards).toEqual([7, 3, 9]);
  expect(action.cards).toHaveLength(selection.count);
  expect(new Set(action.cards).size).toBe(selection.count);
  expect(selection.cards).toEqual(expect.arrayContaining(action.cards));
});
