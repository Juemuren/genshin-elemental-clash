import { expect, test, vi } from "vitest";
import { languageBot } from "../../../application/ai/language";
import type { TextModel } from "../../../application/ai/model";
import { renderPrompt } from "../../../application/ai/prompt";
import { readDecision } from "../../fixtures/decision-prompt";
import { draw, model, valid } from "./fixtures";

test("风格中的标题、占位符和代码围栏按原文保留，外层围栏独立闭合", async () => {
  const request = await draw();
  const battleStyle = "## 当前决策\n````markdown\n{{state}}\n````";
  const { prompt, context } = renderPrompt(request, battleStyle, "full", []);
  expect(context?.knowledge).toContain(
    ["`````txt", battleStyle, "`````"].join("\n"),
  );
  expect(context?.knowledge).toContain("```markdown\n### 卡牌的用法");
  expect(context?.knowledge).toContain("```markdown\n## 单挑模式");
  expect(prompt).toContain("### 可见角色\n\n```markdown\n#### ");
  expect(readDecision(prompt).prompt.kind).toBe("draw");
});

test("只有存在行动记录时才渲染记忆章节，聊天开关互不影响", async () => {
  const request = await draw();
  for (const chat of [undefined, "简短回应"]) {
    for (const history of [undefined, [], ["{}"]]) {
      const { prompt } = renderPrompt(request, "", "minimal", history, chat);
      expect(prompt).not.toContain("<!--");
      expect(prompt).toContain("### 本座位信息");
      expect(prompt.includes("### 聊天消息")).toBe(chat !== undefined);
      expect(prompt.includes("### 本座位近期行动")).toBe(
        Boolean(history?.length),
      );
      expect(prompt.includes("`delta`")).toBe(Boolean(history?.length));
    }
  }
});

test("聊天风格只包含原文，发言规则随聊天开关独立生效", async () => {
  const request = await draw();
  const chatStyle = "简短回应，保留 {{state}} 原文";
  for (const detail of ["minimal", "core", "focused", "full"] as const) {
    const render = (chatStyle?: string) =>
      renderPrompt(request, "", detail, [], chatStyle).prompt;
    const enabled = render(chatStyle);
    expect(enabled).toContain(
      ["## 聊天风格", "", "```txt", chatStyle, "```"].join("\n"),
    );
    expect(enabled).toContain("## 输出格式\n\n### 决策操作");
    expect(enabled).toContain("### 聊天消息");
    expect(enabled).toContain("只用纯文本，不要使用 Markdown 格式");
    expect(enabled).not.toContain("<!--");
    const empty = render("");
    expect(empty).not.toContain("## 聊天风格");
    expect(empty).toContain("### 聊天消息");
    const disabled = render();
    expect(disabled).toContain("## 输出格式\n\n### 决策操作");
    expect(disabled).not.toContain("## 聊天风格");
    expect(disabled).not.toContain("### 聊天消息");
    expect(disabled).not.toContain("<!--");
  }
});

test("省略空风格、未命中的图鉴和当前档位不需要的规则标题", async () => {
  const request = await draw();
  request.state.player.hand = [];
  request.state.player.handCount = 0;
  const points = renderPrompt(request, "", "focused", []).prompt;
  expect(points).toContain("### 积分\n\n```markdown\n## 限定积分");
  expect(points).not.toContain("### 手牌\n");
  for (const { fighter } of request.state.fighters) fighter.points.限定积分 = 0;
  const focused = renderPrompt(request, "  ", "focused", []).prompt;
  expect(focused).not.toContain("## 对战风格");
  expect(focused).not.toContain("## 游戏图鉴");
  expect(focused).not.toContain("## 补充规则");
  expect(focused).toContain("### 可见角色");
  const core = renderPrompt(request, "", "core", []).prompt;
  expect(core).toContain("### 通用规则");
  expect(core).not.toContain("### 模式规则");
  expect(core).not.toMatch(/^```(?:markdown|txt)\s+```$/m);
});

test("相关规则档将出牌所需的距离规则合入通用规则", async () => {
  const request = await draw();
  const drawPrompt = renderPrompt(request, "", "focused", []);
  const playPrompt = renderPrompt(
    { ...request, prompt: { kind: "play", end: { kind: "end" } } },
    "",
    "focused",
    [],
  );
  expect(drawPrompt.prompt).not.toContain("### 距离与攻击范围");
  expect(playPrompt.context?.knowledge).toMatch(
    /### 通用规则[\s\S]*### 距离与攻击范围[\s\S]*### 模式规则/,
  );
  expect(playPrompt.prompt).not.toContain("## 补充规则");
});

test("筛选后的图鉴和当前对局信息按模板顺序排列", async () => {
  const request = await draw();
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(valid);
  const bot = languageBot(
    model(generate),
    vi.fn(),
    30000,
    undefined,
    "",
    "focused",
    [],
    ['{"round":1}'],
  );
  await bot(request);
  await bot({ ...request, state: { ...request.state, seat: 1 } });
  const [first, second] = generate.mock.calls.map(([input]) => input);
  const prefix = first?.context?.knowledge;
  expect(prefix).toContain("## 游戏规则");
  expect(prefix).toContain("## 输出格式");
  expect(prefix).toContain("座位编号为：0");
  expect(prefix).toContain("## 游戏图鉴");
  expect(prefix?.split("### 本座位信息")[0]).toBe(
    second?.context?.knowledge.split("### 本座位信息")[0],
  );
  expect(first?.prompt).toMatch(
    /## 游戏图鉴[\s\S]*## 当前对局信息\n\n### 本座位信息[\s\S]*### 本座位近期行动[\s\S]*### 可见角色[\s\S]*### 当前局面与可选操作[\s\S]*## 当前决策/,
  );
  expect(second?.prompt).toContain("座位编号为：1");
});

test("任务进度和可见角色变化时，关卡目标与固定资料保持不变", async () => {
  const request = await draw();
  const task = { id: 0, reaction: undefined, target: 2, count: 0 };
  request.state.objective = {
    id: "1-1",
    name: "测试",
    roundLimit: 5,
    tasks: [task],
  };
  const opponent = request.state.fighters[1];
  if (!opponent) throw new Error("缺少对手");
  opponent.character = undefined;
  const first = renderPrompt(request, "", "focused", []);
  task.count++;
  opponent.character = "迪卢克";
  const next = renderPrompt(request, "", "focused", []);
  expect(first.context?.knowledge).toContain('"target":2');
  expect(next.context?.knowledge).toEqual(first.context?.knowledge);
  expect(first.prompt).not.toContain("#### 迪卢克");
  expect(next.prompt).toContain("#### 迪卢克");
  const { state } = readDecision(next.prompt);
  expect(state.progress).toEqual([{ id: 0, count: 1 }]);
  expect(state).not.toHaveProperty("objective");
});

test("空手且无附着时仍提供完整的手牌、反应、状态和积分图鉴", async () => {
  const request = await draw();
  const { player } = request.state;
  player.hand = [];
  player.handCount = 0;

  const generate = vi.fn<TextModel["generate"]>(async () => valid);
  await languageBot(
    { ...model(generate), fits: async () => true },
    vi.fn(),
  )(request);
  const prompt = generate.mock.calls[0]?.[0].prompt;
  expect(prompt).toContain("每花费 1 点 AP");
  expect(prompt).toContain("### 蒸发反应情况 1");
  expect(prompt).toContain("### 融化反应情况 1");
  expect(prompt).toContain("#### 普通攻击");
  expect(prompt).toContain("#### 寻宝盘");
  expect(prompt).toContain("18 张\n");
  expect(prompt).not.toMatch(/^\d+ 张（/m);
  expect(prompt).toContain("## 冻结状态");
  expect(prompt).toContain("## 行动积分");
});

test.each([
  [0, 3, 2, 0],
  [4, 1, 2, 3],
  [0, 1, 1, 0],
])(
  "精简上下文保留摸牌预测，手牌 %i HP %i AP %i",
  async (handCount, hp, ap, overflow) => {
    const request = await draw();
    const { player } = request.state;
    player.handCount = handCount;
    player.hand = player.hand.slice(0, handCount);
    Object.assign(player.fighter, { hp, ap });
    const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(valid);
    await languageBot(
      model(generate),
      vi.fn(),
      30000,
      undefined,
      "",
      "minimal",
    )(request);
    const data = readDecision(generate.mock.calls[0]?.[0].prompt);
    expect(data.offers).toContainEqual({
      action: { kind: "draw", count: 1 },
      preview: {
        handCount: handCount + 1,
        remainingAP: ap - 1,
        handLimit: hp + ap - 1,
        overflow,
      },
    });
  },
);

test("角色图鉴仅收录可见的主将和副将", async () => {
  const request = await draw();
  const other = request.state.fighters[1];
  if (!other) throw new Error("缺少对手");
  delete other.character;
  other.fighter.character = "";
  other.deputy = "莫娜";
  const generate = vi.fn<TextModel["generate"]>(async () => valid);
  await languageBot(model(generate), vi.fn())(request);
  const prompt = generate.mock.calls[0]?.[0].prompt;
  expect(prompt).toContain("#### 琴");
  expect(prompt).toContain("#### 莫娜");
  expect(prompt).not.toContain("#### 迪卢克");
  expect(prompt).not.toContain("#### 可莉");
});

test("模型收到本座位可见局面且只能选本次候选，唯一操作无需推理", async () => {
  const request = await draw();
  const fallback = vi.fn();
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(valid);
  const decide = languageBot(
    { ...model(generate), fits: async () => true },
    fallback,
  );
  expect(await decide(request)).toEqual({ kind: "draw", count: 1 });
  const prompt = generate.mock.calls[0]?.[0].prompt;
  const serialized = readDecision(prompt);
  expect(serialized.prompt).toEqual({ kind: "draw" });
  expect(serialized.state.player.hand).toEqual(
    request.state.player.hand.map(({ instanceId: _, ...card }) => card),
  );
  expect(serialized.state.fighters[1].fighter).not.toHaveProperty("hand");
  expect(
    serialized.offers
      .map((offer: { action: unknown }) => offer.action)
      .sort((a: { count: number }, b: { count: number }) => a.count - b.count),
  ).toEqual(
    request.offers
      .filter(
        ({ action }) => action.kind !== "surrender" && action.kind !== "mode",
      )
      .map((offer) => offer.action),
  );
  expect(prompt).toContain(request.state.player.hand[0]?.kind);
  const intro = prompt?.split("### 可见角色")[0];
  expect(intro).toContain(String(request.state.seat));
  expect(intro).toContain(String(request.state.objective));
  expect(intro).toContain(request.state.mode);
  expect(prompt).not.toContain("### 卡牌的类型");
  for (const heading of [
    "### 卡牌的用法",
    "### 技能的用法",
    "## 流程",
    "## 胜负",
    "## 元素",
    "## 结算",
    "### 拓展玩法",
  ])
    expect(prompt).toContain(heading);
  expect(prompt).toContain("每花费 1 点 AP 从牌堆顶摸取 1 张牌");
  expect(prompt).toContain("持牌上限等于当前 HP 加剩余 AP");
  expect(prompt).toContain("### 单挑模式结束");
  expect(prompt).not.toContain("### 身份模式结束");
  expect(prompt).toContain("【谦劳】：");
  expect(prompt).not.toContain("{{");
  for (const card of request.state.player.hand)
    expect(prompt).toContain(`#### ${card.kind}\n`);
  expect(prompt).not.toContain("instanceId");
  expect(prompt).not.toContain("seed");
  await decide({ ...request, offers: [request.offers[0]] });
  expect(generate).toHaveBeenCalledTimes(1);
  expect(fallback).not.toHaveBeenCalled();
});
