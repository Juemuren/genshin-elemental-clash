import {
  actionConstraint,
  type DecisionRequest,
  decideBasic,
  languageDecision,
} from "@gec/controllers";
import Ajv from "ajv";
import { expect, test, vi } from "vitest";
import { languageBot } from "../../../application/ai/language";
import { createLlmRuntime } from "../../../application/ai/llm-runtime";
import {
  type DecisionStat,
  summarize,
} from "../../../application/ai/llm-statistics";
import type { TextModel } from "../../../application/ai/model";
import { battleStyles, examples } from "../../../application/ai/presets";
import { runProbe } from "../../../application/ai/probe";
import { renderPrompt } from "../../../application/ai/prompt";
import { createExecution } from "../../../application/execution";
import { browserModel } from "../../../infrastructure/prompt-api";
import { decisionBlock, readDecision } from "../../fixtures/decision-prompt";
import { playTrial } from "../../fixtures/evaluation";

const validator = new Ajv();
const setup = {
  座位: [
    { character: "琴", local: true },
    { character: "迪卢克", local: false },
  ],
};
async function draw() {
  const match = createExecution("单挑模式", setup);
  const { state } = await match.engine.start(42);
  const request = match.request(state, 0);
  if (!request) throw new Error("应当等待摸牌");
  return request;
}

function model(generate: TextModel["generate"]) {
  return { generate, close: vi.fn() };
}
const valid = '{"kind":"draw","count":1}';

test("聊天只随已执行的合法决策发送一次，且独立于对局记忆", async () => {
  const request = await draw();
  const runtime = createLlmRuntime();
  const send = vi.fn();
  const reply = { kind: "draw", count: 1, chat: " 好牌！ " };
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockResolvedValueOnce(JSON.stringify(reply))
    .mockResolvedValueOnce(JSON.stringify({ ...reply, count: 99 }))
    .mockResolvedValue(valid);
  await runtime.prepare({
    availability: async () => "available",
    open: async () => model(generate),
  });
  const bot = runtime.controllerFor([], send);
  try {
    const plain = languageDecision(request);
    if (plain.kind === "forced") throw new Error("缺少选项");
    expect(plain.resolve(JSON.stringify(reply))).toBeUndefined();
    expect(validator.validate(plain.schema, reply)).toBe(false);
    runtime.setProfile({
      memory: false,
      context: "minimal",
      battleStyle: "sport",
      customBattleStyle: "",
      chat: true,
      chatStyle: "custom",
      customChatStyle: "用七言诗交流",
      testPrompt: "",
      testSchema: "",
    });
    const action = await bot(request);
    const generation = generate.mock.calls[0]?.[0];
    expect(generation?.prompt).toContain("用七言诗交流");
    if (!generation?.schema) throw new Error("缺少约束");
    expect(validator.validate(generation.schema, reply)).toBe(true);
    expect(validator.validate(generation.schema, JSON.parse(valid))).toBe(true);
    expect(action).toEqual(JSON.parse(valid));
    expect(send).not.toHaveBeenCalled();
    bot.applied(request, action, request.state);
    bot.applied(request, action, request.state);
    expect(send).toHaveBeenCalledWith(request.state.seat, "好牌！");
    for (let i = 0; i < 2; i++)
      bot.applied(request, await bot(request), request.state);
    expect(send).toHaveBeenCalledTimes(1);
  } finally {
    runtime.stop();
  }
});

test("浏览器只追加已提交的可见得失，静态资料按座位复用，临时推理不会污染会话", async () => {
  const request = await draw();
  const added: string[] = [];
  const calls: { prior: string; body: string }[] = [];
  const live = new Set<object>();
  function create(prior = "") {
    const session = {
      contextWindow: 100000,
      get contextUsage() {
        return prior.length;
      },
      measureContextUsage: async (text: string) => text.length,
      append: async (messages: { content: string }[]) => {
        for (const { content } of messages) {
          added.push(content);
          prior += content;
        }
      },
      clone: async () => create(prior),
      prompt: async (body: string) => {
        calls.push({ prior, body });
        prior += body;
        return valid;
      },
      destroy() {
        live.delete(session);
      },
    };
    live.add(session);
    return session;
  }
  const runtime = createLlmRuntime();
  await runtime.prepare(
    browserModel({
      LanguageModel: {
        availability: async () => "available",
        create: async () => create(),
      },
    }),
  );
  const first = runtime.controllerFor([]);
  const other = runtime.controllerFor([]);
  try {
    await first(request);
    const action = await first(request);
    expect(added).toHaveLength(1);
    expect(added[0]).toContain("## 游戏规则");
    expect(added[0]).toContain("## 游戏图鉴");
    expect(added[0]).not.toContain("## 可见角色");
    expect(added[0]).not.toContain("## 当前决策");
    expect(calls[1]?.body).not.toContain("## 游戏规则");
    expect(calls[1]?.prior).not.toContain("## 本座位近期行动");
    const after = structuredClone(request.state);
    const own = after.fighters[request.state.seat];
    if (!own) throw new Error("缺少行动者");
    own.fighter.ap--;
    own.handCount++;
    first.applied(request, action, after);
    const next = structuredClone(request);
    next.state = structuredClone(after);
    const opponent = next.state.fighters[1];
    if (!opponent) throw new Error("缺少对手");
    opponent.fighter.hp--;
    const second = await first(next);
    expect(calls[2]?.prior).toContain('"action":{"kind":"draw","count":1}');
    expect(calls[2]?.prior).toContain('"delta":[{"seat":0,"ap":-1,"hand":1}]');
    expect(calls[2]?.prior).toContain('"later":[{"seat":1,"hp":-1}]');
    expect(calls[2]?.prior).not.toContain("instanceId");
    expect(calls[2]?.body).toContain("## 当前决策");
    first.applied(next, second, next.state);
    await first(next);
    expect(added).toHaveLength(3);
    expect(added[2]).not.toContain("## 本座位近期行动");
    expect(added[2]).not.toContain('"later"');
    const combined = (calls[3]?.prior ?? "") + (calls[3]?.body ?? "");
    const records = combined.match(/^```jsonl\n([\s\S]*?)\n```$/m)?.[1];
    expect(records?.split("\n").map((line) => JSON.parse(line).source)).toEqual(
      ["success", "success"],
    );
    expect(readDecision(combined).prompt.kind).toBe("draw");
    await other(request);
    expect(calls[4]?.prior).not.toContain("## 本座位近期行动");
    await runtime.test({ prompt: "工作台" }, new AbortController().signal);
    expect(calls.at(-1)?.prior).toBe("");
    first.close();
    other.close();
    expect(live.size).toBe(1);
  } finally {
    runtime.stop();
  }
  expect(live.size).toBe(0);
});

test("风格中的标题、占位符和代码围栏按原文保留，外层围栏独立闭合", async () => {
  const request = await draw();
  const battleStyle = "## 当前决策\n````markdown\n{{state}}\n````";
  const { prompt, context } = renderPrompt(request, battleStyle, "full", []);
  expect(context?.knowledge).toContain(
    ["`````txt", battleStyle, "`````"].join("\n"),
  );
  expect(context?.knowledge).toContain("```markdown\n### 卡牌的用法");
  expect(context?.knowledge).toContain("```markdown\n## 单挑模式");
  expect(prompt).toContain("## 可见角色\n\n```markdown\n#### ");
  expect(readDecision(prompt).prompt.kind).toBe("draw");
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
  expect(focused).toContain("## 可见角色");
  const core = renderPrompt(request, "", "core", []).prompt;
  expect(core).toContain("### 通用规则");
  expect(core).not.toContain("### 模式规则");
  expect(core).not.toMatch(/^```(?:markdown|txt)\s+```$/m);
});

test("相同模式的通用资料排在座位之前，按局面筛选的图鉴排在行动记录之后", async () => {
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
  expect(prefix).not.toContain("## 游戏图鉴");
  expect(prefix?.split("## 本座位信息")[0]).toBe(
    second?.context?.knowledge.split("## 本座位信息")[0],
  );
  expect(first?.prompt).toMatch(
    /## 本座位信息[\s\S]*## 本座位近期行动[\s\S]*## 游戏图鉴[\s\S]*## 当前决策/,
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

test("历史超出容量时先移除旧记录，保留本次局面、候选和约束", async () => {
  const request = await draw();
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(valid);
  const fits = vi.fn<NonNullable<TextModel["fits"]>>(
    async ({ prompt }) => !prompt.includes("## 本座位近期行动"),
  );
  const fallback = vi.fn();
  const attempts: DecisionStat["attempts"] = [];
  await languageBot(
    { ...model(generate), fits },
    fallback,
    30000,
    undefined,
    "",
    "focused",
    attempts,
    ['{"round":1}', '{"round":2}'],
  )(request);
  expect(fits).toHaveBeenCalledTimes(3);
  expect(fits.mock.calls[1]?.[0].context?.history).not.toContain('"round":1');
  expect(fits.mock.calls[1]?.[0].context?.history).toContain('"round":2');
  expect(attempts.map((a) => a.historyCount)).toEqual([2, 1, 0]);
  expect(
    summarize([{ seat: 0, phase: "draw", ms: 0, outcome: "success", attempts }])
      .downgrades,
  ).toBe(0);
  const original = fits.mock.calls[0]?.[0];
  const sent = generate.mock.calls[0]?.[0];
  expect(original?.context?.history).toContain('"round":1');
  expect(sent?.context?.history).toBe("");
  expect(sent?.prompt).toContain("## 游戏图鉴");
  expect(readDecision(sent?.prompt)).toEqual(readDecision(original?.prompt));
  expect(sent?.prompt).not.toContain("```jsonl");
  expect(sent?.schema).toBe(original?.schema);
  expect(fallback).not.toHaveBeenCalled();
});

test("回退记录实际操作，关闭对局记忆仍复用固定资料，重新开启不带入旧记录", async () => {
  const request = await draw();
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockResolvedValueOnce("bad-reply")
    .mockResolvedValue(valid);
  const runtime = createLlmRuntime();
  await runtime.prepare({
    availability: async () => "available",
    open: async () => model(generate),
  });
  const bot = runtime.controllerFor([]);
  const profile = {
    context: "minimal",
    battleStyle: "sport",
    customBattleStyle: "",
    testPrompt: "",
    chat: false,
    chatStyle: "friendly",
    customChatStyle: "",
    testSchema: "",
  } as const;
  try {
    const action = await bot(request);
    bot.applied(request, action, request.state);
    await bot(request);
    const summary = generate.mock.calls[1]?.[0].context?.history;
    expect(summary).toContain(JSON.stringify(action));
    expect(summary).toContain('"source":"invalid"');
    expect(summary).not.toContain("bad-reply");
    runtime.setProfile({ ...profile, memory: false });
    const second = await bot(request);
    bot.applied(request, second, request.state);
    await bot(request);
    const fixed = generate.mock.calls[2]?.[0].context;
    expect(fixed?.knowledge).toContain("## 输出格式");
    expect(fixed?.history).toBe("");
    expect(generate.mock.calls[3]?.[0].context).toEqual(fixed);
    runtime.setProfile({ ...profile, memory: true });
    await bot(request);
    expect(generate.mock.calls[4]?.[0].context).toEqual(fixed);
  } finally {
    runtime.stop();
  }
});

test("浏览器按输入容量跳过完整图鉴，保留可见局面相关知识", async () => {
  const request = await draw();
  request.state.player.fighter.aura = "hydro";
  const prompt = vi.fn(async (_text: string) => valid);
  const destroy = vi.fn();
  const clone = vi.fn(async () => ({ clone, prompt, destroy }));
  const measureContextUsage = vi.fn(async (text: string) => text.length);
  const provider = browserModel({
    LanguageModel: {
      availability: async () => "available",
      create: async () => ({
        clone,
        prompt,
        destroy,
        measureContextUsage,
        contextWindow: 8000,
        contextUsage: 100,
      }),
    },
  });
  const session = await provider.open(new AbortController().signal, () => {});
  try {
    await languageBot(session, vi.fn())(request);
    expect(measureContextUsage).toHaveBeenCalledTimes(2);
    expect(prompt).toHaveBeenCalledOnce();
    const text = prompt.mock.calls[0]?.[0];
    expect(text).toContain("### 蒸发反应情况 1");
    expect(text).not.toContain("### 融化反应情况 1");
    expect(text).toContain("【谦劳】：");
    for (const card of request.state.player.hand)
      expect(text).toContain(`#### ${card.kind}\n`);
  } finally {
    session.close();
  }
});

test("上下文超限时缩短参考资料并保留请求和约束", async () => {
  const request = await draw();
  const fallback = vi.fn();
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockRejectedValueOnce(
      new DOMException("input too long", "QuotaExceededError"),
    )
    .mockResolvedValue(valid);
  const decide = languageBot(model(generate), fallback);
  expect(await decide(request)).toEqual({ kind: "draw", count: 1 });
  const [first, retry] = generate.mock.calls;
  if (!first || !retry) throw new Error("缺少重试");
  expect(retry[0].prompt.length).toBeLessThan(first[0].prompt.length);
  expect(readDecision(retry[0].prompt)).toEqual(readDecision(first[0].prompt));
  expect(retry[0].schema).toBe(first[0].schema);
  expect(retry[0].prompt).toContain("每花费 1 点 AP");
  await decide(request);
  expect(generate.mock.calls[2]?.[0].prompt.replace(decisionBlock, "")).toBe(
    retry[0].prompt.replace(decisionBlock, ""),
  );
  expect(fallback).not.toHaveBeenCalled();
});

test.each([
  ["QuotaExceededError", 3],
  ["NotSupportedError", 1],
] as const)("模型持续返回 %s 时调用 %i 次再回退", async (name, calls) => {
  const request = await draw();
  const fallback = vi.fn();
  const error = new DOMException("rejected", name);
  const generate = vi.fn<TextModel["generate"]>().mockRejectedValue(error);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    expect(await languageBot(model(generate), fallback)(request)).toEqual(
      decideBasic(request),
    );
    expect(generate).toHaveBeenCalledTimes(calls);
    expect(fallback).toHaveBeenCalledWith("failed");
    expect(warn.mock.calls.at(-1)).toContain(error);
    if (calls === 3) {
      expect(generate.mock.calls[1]?.[0].prompt).not.toContain(
        "### 蒸发反应情况 1",
      );
      expect(generate.mock.calls[2]?.[0].prompt).not.toContain("## 游戏规则");
      expect(generate.mock.calls[2]?.[0].prompt).toContain("## 当前决策");
    }
  } finally {
    warn.mockRestore();
  }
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

test("指定完整档无需容量预检，超限后降至相关图鉴", async () => {
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockRejectedValueOnce(new DOMException("too long", "QuotaExceededError"))
    .mockResolvedValue(valid);
  await languageBot(
    model(generate),
    vi.fn(),
    30000,
    undefined,
    "",
    "full",
  )(await draw());
  expect(generate.mock.calls[0]?.[0].prompt).toContain("### 融化反应情况 1");
  expect(generate.mock.calls[1]?.[0].prompt).not.toContain(
    "### 融化反应情况 1",
  );
});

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
  const intro = prompt?.split("## 可见角色")[0];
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

test("选牌不能跨分配组、重复、缺失或伪造非候选牌", async () => {
  const request = await draw();
  const offer = {
    key: "confirm",
    label: { kind: "confirmCardSelection" },
    action: { kind: "answer", option: "confirm", cards: [] },
    selection: {
      count: 4,
      cards: [1, 2, 3, 4],
      distribution: {
        source: "top",
        groupBy: "颜色",
        lanes: [
          { zone: "牌堆", count: 2 },
          { zone: "牌堆", count: 2 },
        ],
      },
    },
  } satisfies DecisionRequest["offers"][number];
  const turn = languageDecision({ ...request, offers: [offer] });
  if (turn.kind !== "choice") throw new Error("需要分配选牌");
  expect(
    turn.resolve(JSON.stringify({ ...offer.action, cards: [2, 1, 4, 3] })),
  ).toEqual({
    ...offer.action,
    cards: [2, 1, 4, 3],
  });
  for (const ids of [[3, 2, 1, 4], [1, 1, 3, 4], [1], [1, 2, 3, 9]])
    expect(
      turn.resolve(JSON.stringify({ ...offer.action, cards: ids })),
    ).toBeUndefined();
});

test.each([
  "无效",
  "{}",
  '{"kind":"draw","count":-1}',
  '{"kind":"draw","count":987}',
  '{"kind":"draw","count":1,"cards":[1]}',
])("非法输出回退基础策略 %s", async (text) => {
  const request = await draw();
  const fallback = vi.fn();
  expect(
    await languageBot(
      model(async () => text),
      fallback,
    )(request),
  ).toEqual(decideBasic(request));
  expect(fallback).toHaveBeenCalledWith("invalid");
});

test("无响应会超时回退，主动取消不会触发回退", async () => {
  const request = await draw();
  const fallback = vi.fn();
  const stuck = model(() => new Promise(() => {}));
  expect(await languageBot(stuck, fallback, 5)(request)).toEqual(
    decideBasic(request),
  );
  expect(fallback).toHaveBeenCalledWith("timeout");
  const cancel = new AbortController();
  const pending = languageBot(stuck, fallback)(request, cancel.signal);
  cancel.abort();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(fallback).toHaveBeenCalledTimes(1);
});

test("后到的旧模型必须释放，不能覆盖新的提供方", async () => {
  const runtime = createLlmRuntime();
  const old = Promise.withResolvers<TextModel>();
  const first = model(async () => valid);
  const next = model(async () => valid);
  const pending = runtime.prepare(
    { availability: async () => "available", open: () => old.promise },
    true,
  );
  await runtime.prepare({
    availability: async () => "available",
    open: async () => next,
  });
  old.resolve(first);
  await pending;
  expect(first.close).toHaveBeenCalledOnce();
  expect(runtime.state.getState().kind).toBe("ready");
  runtime.stop();
  expect(next.close).toHaveBeenCalledOnce();
});

test("浏览器仅声明英文输出，每次请求销毁独立副本，异常也释放", async () => {
  const destroy = vi.fn();
  const clone = vi.fn(async () => ({
    clone,
    prompt: async () => {
      throw new Error("failed");
    },
    destroy,
  }));
  const availability = vi.fn(async () => "available" as const);
  const create = vi.fn(async () => ({
    clone,
    prompt: async () => valid,
    destroy,
  }));
  const provider = browserModel({
    LanguageModel: {
      availability,
      create,
    },
  });
  await provider.availability();
  const output = { expectedOutputs: [{ type: "text", languages: ["en"] }] };
  expect(availability).toHaveBeenCalledWith(output);
  const { signal } = new AbortController();
  const session = await provider.open(signal, () => {});
  expect(create).toHaveBeenCalledWith(expect.objectContaining(output));
  for (let i = 0; i < 2; i++)
    await expect(
      session.generate({ prompt: "测试", schema: {} }, signal),
    ).rejects.toThrow("failed");
  session.close();
  expect(clone).toHaveBeenCalledTimes(2);
  expect(destroy).toHaveBeenCalledTimes(3);
});

test("模拟提供方通过结构化接口完成整局，不依赖浏览器", async () => {
  const fallback = vi.fn();
  const report = await playTrial({
    mode: "单挑模式",
    setup,
    seed: 42,
    candidateSeat: 0,
    maxDecisions: 500,
    candidate: () => (request) => {
      const expected = decideBasic(request);
      return languageBot(
        model(async ({ schema }) => {
          expect(
            validator.validate(schema ?? false, expected),
            validator.errorsText(),
          ).toBe(true);
          return JSON.stringify(expected);
        }),
        fallback,
      )(request);
    },
    opponent: () => decideBasic,
  });
  expect(report.winner).toBeDefined();
  expect(fallback).not.toHaveBeenCalled();
});

test("下载需要主动确认，取消后忽略晚到的进度并关闭模型", async () => {
  const runtime = createLlmRuntime();
  const pending = Promise.withResolvers<TextModel>();
  const loaded = model(async () => valid);
  const open = vi.fn(
    (_signal: AbortSignal, progress: (fraction: number) => void) => {
      progress(0.25);
      return pending.promise;
    },
  );
  const provider = { availability: async () => "downloadable" as const, open };
  await runtime.prepare(provider);
  expect(open).not.toHaveBeenCalled();
  const task = runtime.prepare(provider, true);
  expect(runtime.state.getState()).toEqual({ kind: "loading", progress: 25 });
  runtime.cancel();
  open.mock.calls[0]?.[1](1);
  pending.resolve(loaded);
  await task;
  expect(runtime.state.getState()).toEqual({ kind: "cancelled" });
  expect(loaded.close).toHaveBeenCalledOnce();
});

test("准备模型不消耗测试请求，手动测试独立于对战风格", async () => {
  const runtime = createLlmRuntime();
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(valid);
  await runtime.prepare({
    availability: async () => "available",
    open: async () => model(generate),
  });
  expect(generate).not.toHaveBeenCalled();
  runtime.setProfile({
    memory: true,
    context: "minimal",
    battleStyle: "business",
    customBattleStyle: "",
    testPrompt: "",
    chat: false,
    chatStyle: "friendly",
    customChatStyle: "",
    testSchema: "",
  });
  await runtime.test({ prompt: "测试" }, new AbortController().signal);
  expect(generate.mock.calls[0]?.[0]).toEqual({ prompt: "测试" });
  await runtime.decide(await draw());
  expect(generate.mock.calls[1]?.[0].prompt).toContain(battleStyles.business);
  expect(generate.mock.calls[1]?.[0].prompt).not.toContain("## 游戏规则");
  runtime.stop();
});

test("在推理时关闭功能会中断副本并由基础人机接替", async () => {
  const runtime = createLlmRuntime();
  const started = Promise.withResolvers<AbortSignal>();
  const session = model(
    vi.fn<TextModel["generate"]>().mockImplementation((_, signal) => {
      started.resolve(signal);
      return new Promise(() => {});
    }),
  );
  await runtime.prepare({
    availability: async () => "available",
    open: async () => session,
  });
  const request = await draw();
  const pending = runtime.decide(request);
  const signal = await started.promise;
  runtime.stop();
  await expect(pending).resolves.toEqual(decideBasic(request));
  expect(signal.aborted).toBe(true);
  expect(session.close).toHaveBeenCalledOnce();
});

test.each([
  ['{"kind":"draw","count":0}', "passed"],
  ['{"kind":"draw","count":1}', "passed"],
  ['{"kind":"draw","count":2}', "passed"],
  ['{"kind":"end"}', "mismatch"],
  ['{"kind":"draw","count":1,"cards":[1]}', "mismatch"],
  ['{"kind":"draw","count":3}', "mismatch"],
  ["不是 JSON", "notJson"],
])("手动测试验证 Schema 并保留原始回复 %s", async (text, kind) => {
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(text);
  expect(
    await runProbe(
      generate,
      examples.draw.prompt,
      JSON.stringify(examples.draw.schema),
      new AbortController().signal,
    ),
  ).toMatchObject({ kind, text });
  expect(generate.mock.calls[0]?.[0].schema).toMatchObject({
    properties: { kind: { const: "draw" }, count: { enum: [0, 1, 2] } },
  });
});

test("按局隔离统计，唯一操作、模型未就绪和主动取消不计入模型决策成功率", async () => {
  const runtime = createLlmRuntime();
  const rows: DecisionStat[] = [];
  const decide = runtime.controllerFor(rows);
  const request = await draw();
  await decide(request);
  const started = Promise.withResolvers<void>();
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockRejectedValueOnce(new DOMException("too long", "QuotaExceededError"))
    .mockResolvedValueOnce(valid)
    .mockResolvedValueOnce("invalid")
    .mockImplementationOnce(async (_, signal) => {
      started.resolve();
      return new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason)),
      );
    })
    .mockResolvedValue(valid);
  await runtime.prepare({
    availability: async () => "available",
    open: async () => model(generate),
  });
  await decide({ ...request, offers: [request.offers[0]] });
  await decide(request);
  await decide(request);
  const task = new AbortController();
  const pending = decide(request, task.signal);
  await started.promise;
  task.abort();
  await expect(pending).rejects.toBeDefined();
  await runtime.controllerFor([])(request);
  expect(rows.map((r) => r.outcome)).toEqual([
    "unavailable",
    "forced",
    "success",
    "invalid",
    "cancelled",
  ]);
  expect(rows[2]?.attempts.map((a) => a.status)).toEqual(["overflow", "sent"]);
  expect(rows[3]?.attempts.at(-1)?.debug?.error).toBeTruthy();
  expect(summarize(rows)).toMatchObject({
    decisions: 4,
    requests: 4,
    forced: 1,
    cancelled: 1,
    success: 1,
    invalid: 1,
    attempted: 2,
    missing: 4,
    usage: { total: undefined },
  });
  runtime.stop();
});

test("开发日志区分唯一操作、模型决策与无效操作回退", async () => {
  const runtime = createLlmRuntime();
  const request = await draw();
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockResolvedValueOnce(valid)
    .mockResolvedValue("invalid");
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  try {
    await runtime.prepare({
      availability: async () => "available",
      open: async () => model(generate),
    });
    await runtime.decide({ ...request, offers: [request.offers[0]] });
    expect(log).toHaveBeenLastCalledWith(expect.stringContaining("唯一操作"));
    await runtime.decide(request);
    expect(log).toHaveBeenLastCalledWith(expect.stringContaining("· LLM ·"));
    expect(await runtime.decide(request)).toEqual(decideBasic(request));
    expect(log).toHaveBeenLastCalledWith(
      expect.stringContaining("基础人机回退（无效操作）"),
    );
  } finally {
    log.mockRestore();
    runtime.stop();
  }
});

test("摸牌按实际张数生成约束，保留跳过，不依赖候选顺序", async () => {
  const request = await draw();
  const offers = request.offers
    .filter((offer) => offer.action.kind === "draw")
    .reverse();
  const [first, ...rest] = offers;
  if (!first) throw new Error("缺少摸牌操作");
  const turn = languageDecision({ ...request, offers: [first, ...rest] });
  if (turn.kind !== "choice") throw new Error("需要摸牌候选");
  expect(turn.schema).toEqual({
    type: "object",
    additionalProperties: false,
    required: ["kind", "count"],
    properties: {
      kind: { const: "draw" },
      count: {
        enum: offers.map(
          ({ action }) => action.kind === "draw" && action.count,
        ),
      },
    },
  });
  for (const { action } of offers)
    expect(turn.resolve(JSON.stringify(action))).toEqual(action);
  expect(turn.resolve('{"choice":0,"cards":[]}')).toBeUndefined();
});

test("不同牌与目标不能交叉组合", () => {
  const actions = [
    { kind: "play", card: 2, target: 0 },
    { kind: "play", card: 5, target: 1 },
  ] as const;
  const matches = validator.compile(
    actionConstraint(actions.map((action) => ({ action }))),
  );
  for (const action of actions) expect(matches(action)).toBe(true);
  expect(matches({ kind: "play", card: 2, target: 1 })).toBe(false);
  expect(matches({ kind: "play", card: 5, target: 0 })).toBe(false);
});

test("按候选生成选牌约束，保留原始消息和展示区域", async () => {
  const request = await draw();
  const choose = {
    key: "confirm",
    action: { kind: "answer", option: "confirm", cards: [] },
    label: { kind: "confirmCardSelection" },
    prompt: { kind: "dodgePrompt" },
    previewZones: [{ zone: "牌堆", cards: [7, 12, 23] }],
    selection: { count: 2, cards: [7, 12, 23] },
  } satisfies DecisionRequest["offers"][number];
  const pass = {
    key: "pass",
    action: { kind: "answer", option: "pass", cards: [] },
    label: { kind: "pass" },
  } satisfies DecisionRequest["offers"][number];
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockResolvedValue('{"kind":"answer","option":"confirm","cards":[7,23]}');
  const fallback = vi.fn();
  const action = await languageBot(
    model(generate),
    fallback,
  )({
    ...request,
    prompt: {
      kind: "answer",
      title: { kind: "guardPrompt", amount: 2 },
      preview: [],
      options: [
        { id: "confirm", label: choose.label },
        { id: "pass", label: pass.label },
      ],
    },
    offers: [choose, pass],
  });
  expect(action).toEqual({ ...choose.action, cards: [7, 23] });
  expect(fallback).not.toHaveBeenCalled();
  const generation = generate.mock.calls[0]?.[0];
  expect(generation?.prompt).toContain("previewZones");
  for (const kind of ["dodgePrompt", "guardPrompt", "confirmCardSelection"])
    expect(generation?.prompt).toContain(kind);
  if (!generation?.schema) throw new Error("缺少模型请求");
  const matches = validator.compile(generation.schema);
  expect(matches(action)).toBe(true);
  expect(matches(pass.action)).toBe(true);
  expect(matches({ ...pass.action, cards: [7, 23] })).toBe(false);
  for (const cards of [[7], [7, 8]])
    expect(matches({ ...choose.action, cards })).toBe(false);
  expect(generation.schema).toMatchObject({
    anyOf: [
      {
        properties: {
          option: { const: "confirm" },
          cards: {
            minItems: 2,
            maxItems: 2,
            items: { enum: [7, 12, 23] },
          },
        },
      },
      { properties: { option: { const: "pass" }, cards: { const: [] } } },
    ],
  });
});

test("无约束测试保留纯文本，无效 Schema 不调用模型", async () => {
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue("你好");
  const { signal } = new AbortController();
  expect(await runProbe(generate, "测试", "{", signal)).toMatchObject({
    kind: "schemaError",
  });
  expect(generate).not.toHaveBeenCalled();
  expect(await runProbe(generate, "测试", "", signal)).toMatchObject({
    kind: "received",
    text: "你好",
  });
  expect(generate).toHaveBeenCalledWith({ prompt: "测试" }, signal);
});

test("浏览器拒绝约束时只请求一次，保留原错误", async () => {
  const error = new DOMException("The request is invalid", "NotSupportedError");
  const prompt = vi.fn(async () => {
    throw error;
  });
  const destroy = vi.fn();
  const clone = vi.fn(async () => ({ clone, prompt, destroy }));
  const provider = browserModel({
    LanguageModel: {
      availability: async () => "available",
      create: async () => ({ clone, prompt, destroy }),
    },
  });
  const { signal } = new AbortController();
  const session = await provider.open(signal, () => {});
  try {
    await expect(session.generate(examples.discard, signal)).rejects.toBe(
      error,
    );
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledOnce();
  } finally {
    session.close();
  }
});
