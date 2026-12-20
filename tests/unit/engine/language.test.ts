import { expect, test } from "vitest";
import {
  任意顺序,
  其它角色,
  取较小值,
  可摸牌数,
  可选,
  回复生命,
  如果,
  定义技能,
  将,
  弃置牌,
  摸牌,
  每阶段,
  消耗行动点,
  牌堆顶,
  置于牌堆底,
  自己的,
  获取,
  行动点,
  观看,
  跳过摸牌阶段,
  选择牌,
  选择角色,
  附着元素,
  顺序,
} from "../../../packages/dsl/language";
import { programSchema, responses } from "../../../packages/dsl/language/ast";
import {
  answer,
  begin,
  step,
  waitForOrder,
} from "../../../packages/engine/interpreter";

const play = {
  名称: "雷樱",
  类型: "普通技",
  描述: "",
  时机: 自己的.出牌阶段,
  限制: 每阶段(3),
  发动: 可选({
    消耗: 行动点(1),
    目标: 选择角色(其它角色, 1),
    牌: 选择牌(自己的.手牌或装备.花色为("黑桃"), 1),
  }),
} as const;
const draw = {
  名称: "黎明",
  类型: "普通技",
  描述: "",
  时机: 自己的.摸牌阶段,
  发动: 可选({
    x: 消耗行动点({ 最少: 1, 最多: 取较小值(自己的.行动点, 可摸牌数.整除(2)) }),
  }),
} as const;

test("同一时机允许独立组合移动、分支、分配和后续动作，构建后无闭包", () => {
  const shared = 顺序(摸牌(1), 回复生命(1));
  const rules = [
    定义技能({
      ...play,
      效果: ({ 目标, 牌 }) => 将(牌).正面朝上().置于角色牌上(目标).称为("樱"),
    }),
    定义技能({ ...play, 效果: ({ 目标 }) => 顺序(摸牌(2, 目标), shared) }),
    定义技能({ ...play, 效果: ({ 目标 }) => 附着元素(目标, "火") }),
    定义技能({
      ...draw,
      效果: ({ x }) =>
        顺序(
          观看(牌堆顶(x.乘以(2))).分配为(获取(x), 置于牌堆底(x, 任意顺序)),
          跳过摸牌阶段(),
        ),
    }),
    定义技能({
      ...draw,
      发动: 可选({ 费用: 消耗行动点({ 最少: 1, 最多: 可摸牌数.整除(3) }) }),
      效果: ({ 费用 }) =>
        顺序(
          观看(牌堆顶(费用.乘以(3))).分配为(
            获取(费用),
            置于牌堆底(费用.乘以(2), 任意顺序),
          ),
          如果(费用.至少(2), shared, 摸牌(费用.加上(1))),
          跳过摸牌阶段(),
        ),
    }),
  ];
  for (const rule of rules)
    expect(programSchema.parse(JSON.parse(JSON.stringify(rule)))).toStrictEqual(
      rule,
    );
  expect(rules[0].效果).not.toEqual(rules[1].效果);
});

test("同名变量不可跨程序捕获，反序列化后仍检查引用种类与作用域", () => {
  let leaked = 摸牌(1);
  const first = 定义技能({
    ...draw,
    效果: ({ x }) => {
      leaked = 摸牌(x);
      return leaked;
    },
  });
  expect(() => 定义技能({ ...draw, 效果: () => leaked })).toThrow(/作用域/);
  expect(() => 定义技能({ ...play, 效果: () => 跳过摸牌阶段() })).toThrow(
    /阶段/,
  );
  expect(() => 定义技能({ ...draw, 效果: ({ x }) => 摸牌(x.整除(0)) })).toThrow(
    /除数/,
  );
  const second = 定义技能({ ...play, 效果: () => 摸牌(1) });
  for (const invalid of [
    { ...first, 发动: [...first.发动, ...first.发动] },
    { ...first, 效果: { kind: "unknown" } },
    {
      ...first,
      效果: { ...first.效果, target: { kind: "variable", name: "x" } },
    },
    { ...second, 效果: first.效果 },
    { ...first, 效果: { ...first.效果, run: () => true } },
  ])
    expect(programSchema.safeParse(invalid).success).toBe(false);
});

function typeChecks() {
  定义技能({
    ...play,
    效果: (_, event) => {
      // @ts-expect-error 出牌阶段没有伤害修正权限
      return event.抵消伤害(1);
    },
  });
  定义技能({
    ...play,
    时机: 自己的.出牌阶段使用手牌后,
    条件: ({ 使用的牌, 上一张牌 }) => {
      // @ts-expect-error 上一张牌必须先收窄
      return 使用的牌.点数相同(上一张牌);
    },
    效果: () => 摸牌(1),
  });
  定义技能({
    ...play,
    效果: ({ 目标, 牌 }) => {
      // @ts-expect-error 角色引用不是牌
      将(目标);
      // @ts-expect-error 牌不能成为摸牌的角色
      摸牌(1, 牌);
      // @ts-expect-error 角色不是数值
      摸牌(目标);
      // @ts-expect-error 不能将牌当作数量
      自己的.行动点.乘以(牌);
      return 摸牌(1, 目标);
    },
  });
  // @ts-expect-error 未绑定的符号
  定义技能({ ...draw, 效果: ({ 不存在 }) => 摸牌(不存在) });
}
void typeChecks;

test("雷樱的单牌和角色绑定保持各自的实例标识", () => {
  const rule = 定义技能({
    ...play,
    效果: ({ 牌, 目标 }) => 将(牌).正面朝上().置于角色牌上(目标).称为("樱"),
  });
  const start = begin(
    programSchema.parse(JSON.parse(JSON.stringify(rule))),
    "甲",
    { targets: ["乙"], cards: ["实例-1"], paid: 1 },
  );
  expect(
    step(start, { hp: 4, playDamage: 0, ap: 0, available: 0 }),
  ).toMatchObject({
    kind: "emit",
    command: {
      kind: "move",
      target: "乙",
      cards: ["实例-1"],
      face: "正面",
      pile: "樱",
    },
  });
});

test("恢复分配后从剩余指令继续，保留绑定并重新读取局面", () => {
  const rule = 定义技能({
    ...draw,
    效果: ({ x }) =>
      顺序(
        观看(牌堆顶(x.乘以(2))).分配为(获取(x), 置于牌堆底(x, 任意顺序)),
        如果(自己的.行动点.至少(1), 回复生命(x), 摸牌(x)),
        跳过摸牌阶段(),
      ),
  });
  const start = begin(
    programSchema.parse(JSON.parse(JSON.stringify(rule))),
    "甲",
    { targets: [], cards: [], paid: 2 },
  );
  const before = structuredClone(start);
  const result = step(start, { hp: 4, playDamage: 0, ap: 1, available: 4 });
  expect(start).toEqual(before);
  if (result.kind !== "emit" || result.command.kind !== "preview")
    throw new Error("缺少预览");
  const wait = waitForOrder(
    result.next,
    result.command.lanes,
    [11, 12, 13, 14],
  );
  const json = JSON.stringify(wait);
  for (const ids of [
    [11, 12, 13],
    [11, 11, 13, 14],
    [11, 12, 13, 15],
  ]) {
    const refused = answer(wait, { kind: "order", ids });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.state).toBe(wait);
    expect(JSON.stringify(wait)).toBe(json);
  }
  const order = { kind: "order", ids: [14, 12, 13, 11] } as const;
  const resumed = answer(JSON.parse(json), order);
  expect(resumed).toEqual(answer(wait, order));
  if (!resumed.ok) throw new Error("应接受完整分配");
  expect(resumed.groups.map((g) => g.cards)).toEqual([
    [14, 12],
    [13, 11],
  ]);
  const facts = { hp: 4, playDamage: 0, ap: 0, available: 2 };
  const follow = step(resumed.next, facts);
  if (follow.kind !== "emit") throw new Error("缺少后续指令");
  expect(follow.command).toEqual({ kind: "draw", count: 2, target: "甲" });
  expect(step(resumed.next, { ...facts, ap: 1 })).toMatchObject({
    command: { kind: "heal", count: 2 },
  });
  const last = step(follow.next, facts);
  if (last.kind !== "emit") throw new Error("缺少跳过阶段");
  expect(last.command).toEqual({ kind: "skip", phase: "摸牌阶段" });
  expect(step(last.next, facts)).toEqual({ kind: "done" });
  function invalidTransitions() {
    // @ts-expect-error 不能直接将等待态作为运行态推进
    step(wait, facts);
    // @ts-expect-error 普通行动不能回答分配决策
    answer(wait, { kind: "end" });
  }
  void invalidTransitions;
});

test("弃置费用只绑定数量，反序列化拒绝将已支付的牌再次移入手牌", () => {
  const cost = 定义技能({
    ...play,
    发动: 可选({ 张数: 弃置牌(自己的.手牌, 1) }),
    效果: ({ 张数 }) => {
      // @ts-expect-error 已支付的牌不能再次移动
      const invalid = () => 将(张数);
      void invalid;
      return 摸牌(张数);
    },
  });
  expect(() =>
    programSchema.parse({
      ...cost,
      效果: {
        kind: "gain",
        cards: { kind: "variable", name: "张数" },
        target: { kind: "self" },
      },
    }),
  ).toThrow(/已支付/);
});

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
