import { reactionTemplates, 定义元素反应 } from "@gec/data/templates/reactions";
import { reactionAt } from "@gec/dsl/language/elements";
import { expect, expectTypeOf, test } from "vitest";
import {
  type Element,
  elements,
  loadReactions,
  reactionFor,
} from "../../src/elements";

const reactions = [
  ["hydro", "pyro", "蒸发反应"],
  ["cryo", "pyro", "融化反应"],
  ["electro", "hydro", "感电反应"],
  ["electro", "pyro", "超载反应"],
  ["cryo", "electro", "超导反应"],
  ["cryo", "hydro", "冻结反应"],
  ["dendro", "hydro", "生长反应"],
  ["cryo", "dendro", "休眠反应"],
  ["dendro", "electro", "激发反应"],
  ["dendro", "pyro", "燃烧反应"],
  ["ameno", "geo", "侵蚀反应"],
  ...(["cryo", "dendro", "electro", "hydro", "pyro"] as const).flatMap(
    (element) => [
      ["ameno", element, "扩散反应"] as const,
      ["geo", element, "石化反应"] as const,
    ],
  ),
] satisfies ReadonlyArray<readonly [Element, Element, string]>;

const expected = new Map(
  reactions.map(([first, second, name]) => [
    [first, second].sort().join("+"),
    name,
  ]),
);

const pairs = elements.flatMap((first) =>
  elements.map((second) => ({
    first,
    second,
    reaction: expected.get([first, second].sort().join("+")),
  })),
);

test.each(pairs)(
  "$first + $second → $reaction",
  ({ first, second, reaction }) => {
    expect(reactionFor(first, second)).toBe(reaction);
  },
);

test("反向声明同一元素组合不能覆盖已有反应", () => {
  const other = 定义元素反应({
    名称: "测试反应",
    描述: "与冻结反应的元素组合相同",
    元素组合: [["冰", "水"]],
    效果: { 失去全部: ["AP"] },
  });
  expect(() => loadReactions([reactionTemplates.冻结反应, other])).toThrow(
    /元素组合重复/,
  );
});

test("模板校验拒绝同元素反应，加载时检查每个组合中的元素引用", () => {
  expect(() =>
    定义元素反应({ ...reactionTemplates.冻结反应, 元素组合: [["冰", "冰"]] }),
  ).toThrow();
  const invalid = 定义元素反应({
    ...reactionTemplates.扩散反应,
    元素组合: [
      ["风", "火"],
      ["水", "冰"],
    ],
  });
  expect(() => loadReactions([invalid])).toThrow(/不包含风/);
});

test("反应名保留字面量，引用必须存在于对应索引", () => {
  const template = reactionTemplates.冻结反应;
  const reaction = 定义元素反应({ ...template, 名称: "测试反应" });
  expectTypeOf(reaction.名称).toEqualTypeOf<"测试反应">();
  expect(() =>
    定义元素反应({
      ...template,
      效果: {
        // @ts-expect-error 状态后缀正确但未注册
        进入状态: "未知状态",
      },
    }),
  ).toThrow();
  expect(() =>
    定义元素反应({
      ...template,
      效果: {
        获得积分: {
          // @ts-expect-error 积分后缀正确但未注册
          名称: "未知积分",
          数量: 1,
        },
      },
    }),
  ).toThrow();
});

test("反应不能绕过救援流程直接施加濒死状态", () => {
  const invalid = 定义元素反应({
    ...reactionTemplates.冻结反应,
    效果: { 进入状态: "濒死状态" },
  });
  expect(() => loadReactions([invalid])).toThrow(/濒死状态/);
});

test("反应表脱离构建器后仍按附着顺序解析元素和增伤", () => {
  const table = JSON.parse(
    JSON.stringify(loadReactions([reactionTemplates.蒸发反应])),
  );
  for (const [previous, incoming, amount] of [
    ["hydro", "pyro", 1],
    ["pyro", "hydro", 2],
  ] as const) {
    const rule = reactionAt(table, previous, incoming);
    expect(rule?.steps).toEqual([
      { kind: "damage", element: incoming, count: 1, pool: "self" },
    ]);
    expect(rule?.bonus?.[incoming]).toBe(amount);
  }
});
