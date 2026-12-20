import { expect, test } from "vitest";
import { programSchema, responses } from "../../language/ast";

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
