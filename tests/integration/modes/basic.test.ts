import { expect, test } from "vitest";
import { createMatch } from "../../../src/application/session";
import { playerState } from "../../../src/application/view";
import { createModeMatch } from "../../../src/content/mode-match";
import {
  type DecisionRequest,
  decideBasic,
  decideIdle,
} from "../../../src/controllers";

const bot = { character: "琴", local: false };
const opponent = { character: "迪卢克", local: false };

test.each([1, 17, 42])(
  "基础人机可以在引擎校验下完成单挑（种子 %i）",
  async (seed) => {
    const setup = { 座位: [bot, { ...opponent, local: true }] };
    const match = createMatch("单挑模式", setup, { 0: decideBasic });
    const raw = createModeMatch("单挑模式", setup);
    let { state } = await match.startAsync(seed);
    for (let step = 0; !state.result && step < 200; step++) {
      const options = raw.actionsAt(state, 1);
      if (!options.prompt) throw new Error("未交还决策权");
      const action = decideBasic({
        ...options,
        state: playerState("单挑模式", match, state, 1),
      });
      const result = await match.dispatchAsync(state, action, 1);
      if (!result.ok) throw new Error("非法操作");
      state = result.state;
    }
    expect(state.result).toBeDefined();
    expect(state.fighters.some((f) => f.dead)).toBe(true);
  },
);

function snapshot() {
  let snapshot: DecisionRequest | undefined;
  createMatch(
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

test("摸牌为后续行动留出 AP，手牌过多时跳过", () => {
  const request = snapshot();
  const { player } = request.state;
  player.hand = [];
  player.handCount = 0;
  const action = decideBasic(request);
  expect(action.kind).toBe("draw");
  if (action.kind === "draw") {
    expect(action.count).toBeGreaterThan(0);
    expect(action.count).toBeLessThan(player.fighter.ap);
  }
  player.handCount = player.fighter.hp + player.fighter.ap;
  expect(decideBasic(request)).toEqual({ kind: "draw", count: 0 });
});

test("弃牌和技能选牌优先保留濒死救援牌，不修改候选数组", () => {
  const request = snapshot();
  const { player } = request.state;
  player.fighter.hp = 1;
  player.hand = ["甜甜花酿鸡", "格挡", "过河拆桥"].map((kind, id) => ({
    kind,
    id,
    rank: 1,
    suit: "红桃",
  }));
  const selection = { cards: [0, 1, 2], count: 2 };
  expect(
    decideBasic({ ...request, prompt: { kind: "discard", selection } }),
  ).toEqual({ kind: "discard", cards: [2, 1] });
  expect(selection.cards).toEqual([0, 1, 2]);
  request.prompt = { kind: "play", end: { kind: "end" } };
  request.offers = [
    {
      key: "转换",
      label: { kind: "skill", skill: "转换" },
      action: {
        kind: "skill",
        skill: "转换",
        当作: "普通攻击",
        cards: [],
        targets: [1],
      },
      selection: { ...selection, count: 1 },
    },
  ];
  expect(decideBasic(request)).toMatchObject({ kind: "skill", cards: [2] });
});

test("反贼优先击杀主公，忠臣保留攻击牌，内奸等到单挑才攻击主公", () => {
  const request = snapshot();
  const { state } = request;
  state.mode = "身份模式";
  state.fighters[1].role = "主公";
  state.fighters[1].fighter.hp = 1;
  state.fighters.push(structuredClone(state.fighters[0]));
  state.fighters[2].role = undefined;
  state.player.hand = [{ id: 1, kind: "普通攻击", rank: 1, suit: "红桃" }];
  request.prompt = { kind: "play", end: { kind: "end" } };
  const attack = { kind: "play", card: 1, target: 1 } as const;
  const offer = {
    action: attack,
    label: { kind: "playCard", face: state.player.hand[0] } as const,
    key: "攻击",
  };
  request.offers = [{ ...offer, action: { ...attack, target: 2 } }, offer];
  state.player.role = "反贼";
  expect(decideBasic(request)).toEqual(attack);
  request.offers = [offer];
  state.player.role = "忠臣";
  expect(decideBasic(request)).toEqual({ kind: "end" });
  state.player.role = "内奸";
  expect(decideBasic(request)).toEqual({ kind: "end" });
  state.fighters[2].fighter.dead = true;
  expect(decideBasic(request)).toEqual(attack);
});

test("按伤害选择防御，放弃救援敌人，强制回答时取足牌", () => {
  const request = snapshot();
  const { player, fighters } = request.state;
  player.hand = ["闪避", "格挡"].map((kind, id) => ({
    kind,
    id,
    suit: "红桃",
    rank: 2,
  }));
  const [dodge, guard] = player.hand.map((face) => ({
    id: face.kind,
    label: { kind: "card", face } as const,
    responseCard: face.id,
  }));
  const pass = { id: "pass", label: { kind: "pass" } as const };
  request.prompt = {
    kind: "answer",
    title: { kind: "guardPrompt", amount: 1 },
    preview: [],
    options: [pass, dodge, guard],
  };
  expect(decideBasic(request)).toMatchObject({ option: "格挡" });
  request.prompt.title = { kind: "guardPrompt", amount: 2 };
  expect(decideBasic(request)).toMatchObject({ option: "闪避" });
  fighters[1].fighter.hp = 0;
  request.prompt.title = { kind: "rescuePrompt", character: "迪卢克" };
  request.prompt.options = [
    { id: "救援", label: { kind: "playResponse" } },
    pass,
  ];
  expect(decideBasic(request)).toMatchObject({ option: "pass" });
  request.prompt.title = { kind: "selectCards" };
  request.prompt.options = [
    {
      id: "选择",
      label: { kind: "selectCards" },
      selection: { cards: [0, 1], count: 1 },
    },
  ];
  expect(decideBasic(request)).toEqual({
    kind: "answer",
    option: "选择",
    cards: [1],
  });
});
