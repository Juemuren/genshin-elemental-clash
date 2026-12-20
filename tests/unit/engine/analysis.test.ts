import { expect, test } from "vitest";
import { createModeRulebook } from "../../../packages/content/mode-engine";
import { skillTemplates } from "../../../packages/data/templates";
import attack from "../../../packages/data/templates/cards/基本牌/攻击牌/普通攻击";
import tree from "../../../packages/data/templates/skills/l/雷樱";
import * as lang from "../../../packages/dsl/language";
import { createEngine } from "../../../packages/engine";
import {
  analyzeProgram,
  analyzeRulebook,
} from "../../../packages/engine/analyze";
import { previewAction } from "../../../packages/engine/preview";
import type { Rulebook } from "../../../packages/engine/rules";
import { simulate } from "../../../packages/engine/simulation";
import { registerSkills } from "../../../packages/engine/skills";
import type { TraceEntry } from "../../../packages/engine/trace";

function rules(): Rulebook {
  if (!attack.使用) throw new Error("缺少攻击");
  const charge = lang.定义技能({
    名称: "charge",
    类型: "锁定技",
    描述: "开始时可充能",
    时机: lang.自己的.进入开始阶段,
    发动: lang.自动,
    效果: () =>
      lang.顺序(
        lang.减少行动点(1),
        lang
          .令(lang.自己)
          .选择其一(
            lang.选项("充能", lang.回复行动点(1)),
            lang.选项("放弃", lang.无操作),
          ),
      ),
  });
  return {
    cards: {
      pulse: {
        cost: 2,
        template: {
          ...attack,
          名称: "pulse",
          费用: 2,
          使用: {
            ...attack.使用,
            效果: [
              lang.对每名目标((目标) =>
                lang.造成伤害({ 目标, 点数: 1, 元素: "火" }),
              ),
            ],
          },
        },
      },
    },
    characters: {
      sender: {
        hp: 3,
        ap: 2,
        element: "pulse",
        skills: ["charge"],
      },
      receiver: {
        hp: 2,
        ap: 0,
        element: "signal",
        skills: [],
      },
    },
    skills: { charge: { program: charge } },
    statuses: {},
    points: {},
    rescueStatus: "濒死状态",
    reactions: {
      signal: { pyro: { name: "resonance", bonus: { pyro: 1 } } },
    },
    deck: [{ id: 1, kind: "pulse", rank: 1, suit: "synthetic" }],
    mode: {
      initialHand: [1, 0],
      defeat: ["defeat", "victory"],
      surrenderRound: 3,
    },
  } satisfies Rulebook;
}

test("静态分析汇总指令并报告未绑定输入、重复分支和未知引用", () => {
  const sample = lang.定义技能({
    名称: "sample",
    类型: "普通技",
    描述: "",
    时机: lang.自己的.出牌阶段,
    发动: lang.可选({
      未使用: lang.消耗行动点({ 最少: 1, 最多: lang.自己的.行动点 }),
    }),
    效果: () =>
      lang.顺序(
        lang.无操作,
        lang
          .令(lang.自己)
          .选择其一(
            lang.选项("A", lang.获得积分("未知积分", 1)),
            lang.选项("A", lang.无操作),
          ),
        lang.进入状态(lang.自己, "未知状态"),
      ),
  });
  const base = rules();
  const analysis = analyzeProgram(sample, base);
  expect(analysis.summary.instructions).toBeGreaterThanOrEqual(4);
  expect(analysis.summary.decisions).toBe(1);
  expect(analysis.summary.branches).toBe(1);
  expect(analysis.diagnostics).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ code: "unused-input", severity: "warning" }),
      expect.objectContaining({
        code: "duplicate-option",
        severity: "warning",
      }),
      expect.objectContaining({ code: "unknown-point", severity: "error" }),
      expect.objectContaining({ code: "unknown-status", severity: "error" }),
    ]),
  );
  expect(analysis.diagnostics.some((d) => d.code === "empty-sequence")).toBe(
    true,
  );
});

test("内置技能与模式规则表通过静态分析且没有错误", () => {
  const ruleset = rules();
  expect(analyzeProgram(tree, ruleset).diagnostics).toEqual([]);
  const builtin = registerSkills(
    createModeRulebook({
      team: undefined,
      roundLimit: 2,
      concealResponses: true,
      initialHand: [4, 4],
      surrenderRound: 3,
    }),
    skillTemplates.values(),
  );
  const report = analyzeRulebook(builtin);
  expect(report.programs).toBeGreaterThan(80);
  expect(report.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
});

test("执行跟踪记录指令、命令、等待与终局", async () => {
  const entries: TraceEntry[] = [];
  const engine = createEngine(rules(), [], {
    trace: (entry) => entries.push(entry),
  });
  const started = await engine.start(["sender", "receiver"], 12);
  expect(entries.some((entry) => entry.kind === "wait")).toBe(true);
  const answered = await engine.dispatch(started.state, {
    kind: "answer",
    option: "0",
    cards: [],
  });
  expect(answered.ok).toBe(true);
  expect(
    entries.some(
      (entry) => entry.kind === "step" && entry.program === "charge",
    ),
  ).toBe(true);
  const traced = entries.map((entry, index) => entry.seq === index + 1);
  expect(traced.every(Boolean)).toBe(true);
});

test("动作预览不改动输入状态并报告事件与差异", async () => {
  const engine = createEngine(rules());
  const { state } = await engine.start(["sender", "receiver"], 12);
  const answered = await engine.dispatch(state, {
    kind: "answer",
    option: "0",
    cards: [],
  });
  if (!answered.ok) throw new Error("应可回答");
  const action = { kind: "draw" as const, count: 1 };
  const before = JSON.stringify(answered.state);
  const preview = await previewAction(engine, answered.state, action, 0);
  expect(preview.accepted).toBe(true);
  expect(preview.events.length).toBeGreaterThan(0);
  expect(preview.changes.length).toBeGreaterThan(0);
  expect(JSON.stringify(answered.state)).toBe(before);
  const invalid = await previewAction(
    engine,
    answered.state,
    { kind: "draw", count: -1 },
    0,
  );
  expect(invalid.accepted).toBe(false);
  expect(invalid.changes).toEqual([]);
});

test("AI 模拟按策略推进对局并受步数上限约束", async () => {
  const sample = rules();
  const engine = createEngine({
    ...sample,
    mode: { ...sample.mode, roundLimit: 1 },
  });
  const { state } = await engine.start(["sender", "receiver"], 12);
  const result = await simulate(engine, state, { maxSteps: 3 });
  expect(result.reason).toBe("limit");
  expect(result.steps.length).toBe(3);
  expect(result.state).not.toBe(state);
  const finished = await simulate(engine, state, {
    maxSteps: 40,
    policy: ({ prompt, offers }) => {
      const legal = offers.filter((offer) => offer.action.kind !== "surrender");
      if (!legal.length) return;
      if (prompt?.kind === "draw") return prompt.skip;
      if (prompt?.kind === "play") return prompt.end;
      if (prompt?.kind === "discard")
        return {
          kind: "discard",
          cards: prompt.selection.cards.slice(0, prompt.selection.count),
        };
      if (prompt?.kind === "answer") {
        const pass = legal.find(
          (offer) =>
            offer.action.kind === "answer" && offer.action.option === "pass",
        );
        const picked = pass ?? legal[0];
        return picked.selection
          ? {
              ...picked.action,
              cards: picked.selection.cards.slice(0, picked.selection.count),
            }
          : picked.action;
      }
      return legal[0].action;
    },
  });
  expect(finished.complete).toBe(true);
  expect(finished.reason).toBe("finished");
  expect(finished.state.result).toBeDefined();
});
