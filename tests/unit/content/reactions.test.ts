import { expect, test } from "vitest";
import {
  type Element,
  elements,
  loadReactions,
  reactionFor,
} from "../../../packages/content/elements";
import { 定义元素反应 } from "../../../packages/data/schemas/reactions";
import { reactionTemplates } from "../../../packages/data/templates/reactions";
import { reactionAt } from "../../../packages/dsl/language/elements";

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
