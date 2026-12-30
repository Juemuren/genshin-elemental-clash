import { expect, test } from "vitest";
import { programSchema, responses } from "../../src/ir";

test("自动响应拒绝错配的取消、重复取消和重复时机", () => {
  const 时机 = { 事件: "伤害结算前", 元素: "火" };
  const 效果 = { kind: "cancel", event: "伤害结算前" };
  expect(responses.safeParse([{ 时机, 效果 }]).success).toBe(true);
  for (const entries of [
    [{ 时机, 效果: { ...效果, event: "附着元素前" } }],
    [{ 时机: "进入开始阶段", 效果 }],
    [
      {
        时机: "失去装备",
        有牌: { 持有者: "伤害来源", 名称: "牌堆" },
        效果: { kind: "sequence", steps: [] },
      },
    ],
    [{ 时机, 效果: { kind: "sequence", steps: [效果, 效果] } }],
    [
      { 时机, 效果 },
      { 时机, 效果 },
    ],
  ])
    expect(responses.safeParse(entries).success).toBe(false);
});

test("全场伤害响应的来源绑定不泄漏到缺失分支或后续指令", () => {
  const move = {
    kind: "draw",
    count: { kind: "literal", value: 1 },
    target: { kind: "source" },
  };
  const branch = {
    kind: "ifSource",
    consequent: move,
    otherwise: { kind: "sequence", steps: [] },
  };
  const valid = (效果: unknown) =>
    programSchema.safeParse({
      名称: "监听",
      描述: "",
      类型: "普通技",
      时机: "任意角色受到伤害前",
      发动: [],
      效果,
    }).success;
  expect(valid(branch)).toBe(true);
  expect(valid({ ...branch, otherwise: move })).toBe(false);
  expect(valid({ kind: "sequence", steps: [branch, move] })).toBe(false);
});

test("每个响应时机单独校验伤害来源并定位失败分支", () => {
  const 效果 = {
    kind: "draw",
    count: { kind: "literal", value: 1 },
    target: { kind: "source" },
  };
  const result = responses.safeParse([
    { 时机: "受到有来源伤害前", 效果 },
    { 时机: "进入开始阶段", 效果 },
  ]);
  expect(result.error?.issues.map((issue) => issue.path)).toEqual([
    [1, "效果"],
  ]);
});

test("绑定仅在声明分支中可用，角色不能作为数值读取", () => {
  const read = {
    kind: "draw",
    target: { kind: "self" },
    count: { kind: "variable", name: "邻居" },
  };
  const result = programSchema.safeParse({
    名称: "检查范围",
    类型: "普通技",
    描述: "",
    时机: "出牌阶段",
    发动: [],
    效果: {
      kind: "sequence",
      steps: [
        { kind: "nearby", center: { kind: "self" }, name: "邻居", body: read },
        { ...read, target: read.count, count: { kind: "literal", value: 1 } },
      ],
    },
  });
  expect(result.error?.issues.map((issue) => issue.path)).toEqual([
    ["效果", "steps", 0, "body"],
    ["效果", "steps", 1],
  ]);
  expect(
    result.error?.issues.every((issue) => issue.message.includes("检查范围")),
  ).toBe(true);
});

test("询问必须定义两条出口，循环参数必须交换双方", () => {
  const actor = { kind: "self" };
  const stop = {
    stopped: "甲",
    other: "乙",
    body: { kind: "sequence", steps: [] },
  };
  const op = {
    kind: "alternate",
    first: actor,
    second: actor,
    requirement: { 子类型: "攻击牌" },
    stop,
    success: { kind: "repeat", args: ["second", "first"] },
  };
  const parse = (效果: unknown) =>
    programSchema.safeParse({
      名称: "询问",
      类型: "普通技",
      描述: "",
      时机: "出牌阶段",
      发动: [],
      效果,
    }).success;
  expect(parse(op)).toBe(true);
  for (const invalid of [
    { stop: undefined },
    { success: undefined },
    { success: { kind: "repeat", args: ["first", "first"] } },
    { stop: { ...stop, other: stop.stopped } },
  ])
    expect(parse({ ...op, ...invalid })).toBe(false);
});
