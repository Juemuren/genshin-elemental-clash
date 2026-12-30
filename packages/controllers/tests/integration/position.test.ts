import { createModeMatch } from "@gec/content/mode-match";
import { samplePublicPlay } from "@gec/content/mode-simulation";
import { decisionRequest, projectSeat } from "@gec/content/mode-view";
import { fighterAt, requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { scorePlay } from "../../src/ai/basic";
import { decisionContext } from "../../src/ai/decision";
import { evaluate } from "../../src/ai/position";
import { settle } from "../../src/ai/replay";
import { searchCandidates } from "../../src/ai/search-match";
import { selectionOrder } from "../../src/ai/selection";

test("反击共用同一份采样，胜负分别结算伤害和额外弃牌后才估值", async () => {
  const match = createModeMatch("训练模式", {
    座位: [
      { character: "琴", local: true },
      { character: "公子", local: false },
    ],
    初始局面: {
      座位: [
        { 手牌: ["普通攻击", "格挡"] },
        { 手牌: ["格挡", "普通攻击", "普通攻击"] },
      ],
    },
  });
  const start = await match.start(42);
  const draw = await match.dispatch(start.state, { kind: "draw", count: 0 }, 0);
  if (!draw.ok) throw new Error("缺少出牌阶段");
  const attack = fighterAt(draw.state.fighters, 0).hand.find(
    (card) => card.kind === "普通攻击",
  );
  if (!attack) throw new Error("缺少攻击牌");
  const before = projectSeat("训练模式", match, draw.state, 1);
  const origin = samplePublicPlay(
    { before, card: attack.id, targets: [1] },
    1000,
  );
  if (!origin) throw new Error("缺少公开出牌样本");
  // 将攻击者未打出的牌和牌堆顶牌交换，响应者的采样和候选不应变化。
  const hidden = structuredClone(draw.state);
  const hand = fighterAt(hidden.fighters, 0).hand;
  const index = hand.findIndex((card) => card.id !== attack.id);
  const top = requireAt(hidden.deck, 0, "牌堆顶");
  hidden.deck[0] = requireAt(hand, index, "攻击者暗牌");
  hand[index] = top;
  const other = samplePublicPlay(
    {
      before: projectSeat("训练模式", match, hidden, 1),
      card: attack.id,
      targets: [1],
    },
    1000,
  );
  if (!other) throw new Error("更换暗牌后无法恢复");
  const { rules, action } = origin;
  expect(other.action).toEqual(action);
  expect(other.rules.state).toEqual(rules.state);
  const block = await rules.advance(rules.state, action);
  const guard = block.decision?.options.find(
    (option) => option.responseCard !== undefined,
  );
  if (!guard) throw new Error("缺少格挡");
  const trigger = await rules.advance(block, {
    kind: "answer",
    option: guard.id,
    cards: [],
  });
  expect(trigger.decision?.activationSkill).toBe("反击");
  const duel = await rules.advance(trigger, {
    kind: "answer",
    option: "activate",
    cards: [],
  });
  const attacker = fighterAt(duel.fighters, 0);
  const defender = fighterAt(duel.fighters, 1);
  // 固定同一份样本中的点数，双方各消耗一张拼点牌。
  requireAt(attacker.hand, 0, "对手拼点牌").rank = 7;
  const high = requireAt(defender.hand, 0, "大牌");
  const low = requireAt(defender.hand, 1, "小牌");
  high.rank = 12;
  low.rank = 2;
  const snapshot = structuredClone(duel);
  async function branch(id: number) {
    const next = await rules.advance(duel, {
      kind: "answer",
      option: "confirm",
      cards: [id],
    });
    expect(await settle(rules, next, undefined, () => true)).toBeUndefined();
    const end = await settle(rules, next);
    if (!end) throw new Error("响应未结算");
    return {
      hp: fighterAt(end.fighters, 0).hp,
      hand: fighterAt(end.fighters, 1).hand.length,
      score: evaluate(end, rules)(1),
    };
  }
  const win = await branch(high.id);
  const loss = await branch(low.id);
  expect(win.hp).toBe(attacker.hp - 1);
  expect(loss.hp).toBe(attacker.hp);
  expect(win.hand).toBe(1);
  expect(loss.hand).toBe(0);
  expect(win.score).toBeGreaterThan(loss.score);
  expect(duel).toEqual(snapshot);
});

test("同一出牌请求中替换同效果的牌名和技能名不改变评分或候选顺序", async () => {
  const match = createModeMatch("训练模式", {
    座位: [
      { character: "琴", local: true },
      { character: "迪卢克", local: false },
    ],
    初始局面: { 座位: [{ 手牌: ["黑剑"] }, {}] },
  });
  const start = await match.start(42);
  const draw = await match.dispatch(start.state, { kind: "draw", count: 0 }, 0);
  if (!draw.ok) throw new Error("缺少出牌阶段");
  function rank(name: string, skill: string) {
    const request = decisionRequest("训练模式", match, draw.state, 0);
    if (!request) throw new Error("缺少出牌请求");
    // 固定合法目标和费用，只对照武器装备收益与摸一张牌的收益，不执行不同触发时机的技能。
    const card = requireAt(request.state.player.hand, 0, "武器");
    card.kind = name;
    const play = { kind: "play" as const, card: card.id, target: 0 };
    const use = { kind: "skill" as const, skill, cards: [] };
    request.offers = [
      { key: "draw", label: { kind: "skill", skill }, action: use },
      { key: "weapon", label: { kind: "card", face: card }, action: play },
      { key: "end", label: { kind: "pass" }, action: { kind: "end" } },
    ];
    const context = decisionContext(request);
    const order = selectionOrder(request);
    return {
      scores: [scorePlay(context, play, order), scorePlay(context, use, order)],
      moves: searchCandidates(request).map(({ action, prior }) => [
        action.kind,
        prior,
      ]),
    };
  }
  const baseline = rank("黑剑", "寻宝");
  for (const score of baseline.scores) expect(score).toBeGreaterThan(0);
  expect(rank("决斗之枪", "寻宝")).toEqual(baseline);
  expect(rank("黑剑", "习剑")).toEqual(baseline);
});
