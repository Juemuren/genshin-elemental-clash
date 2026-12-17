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
  顺序,
} from "../../../data/language";
import { programSchema } from "../../../data/language/ast";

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
