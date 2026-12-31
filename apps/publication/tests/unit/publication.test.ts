import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { wrap } from "../../src/card/layout";
import { face, marker, sizes } from "../../src/card/svg";
import { artwork } from "../../src/content/artwork";
import { characters, effectText, hands } from "../../src/content/catalog";
import { archive, rulesWithImages } from "../../src/content/documents";
import { deck, examples } from "../../src/deck";
import { archiveBook, rulesBook } from "../../src/print/book";
import { inventory, reverseColumns, sheets } from "../../src/print/sheets";

const fullWidth = () => 1;
const cards = deck(fullWidth);
test("本地插图允许留空或缺失", () => {
  expect(artwork()).toBe("");
  expect(artwork("")).toBe("");
  expect(artwork("测试/不存在的插图.png")).toBe("");
});
test("手牌和角色牌按各自的 DSL 路径加载插图", () => {
  const illustrated = deck(fullWidth, (path) => (path ? "test-image" : ""));
  for (const kind of ["手牌", "角色"]) {
    expect(
      illustrated.some(
        (c) => c.kind === kind && c.svg.includes('href="test-image"'),
      ),
    ).toBe(true);
  }
});
test("提交的文档及插图与当前模板同步", () => {
  const read = (name: string) =>
    readFileSync(name, "utf8").replaceAll("\r\n", "\n");
  const rules = read("docs/user/rules.md");
  const files = examples();
  expect(rulesWithImages(rules, files)).toBe(rules);
  const catalog = read("docs/user/archives.md");
  expect(archive(catalog)).toBe(catalog);
  for (const [name, { svg }] of files)
    expect(read(`assets/cards/examples/${name}.svg`)).toBe(svg);
});
test("同名手牌的相同花色和点数共用一张牌面，保留印刷份数", () => {
  for (const entry of hands) {
    const faces = cards.filter(
      (card) => card.kind === "手牌" && card.name === entry.name,
    );
    const printed = faces.flatMap((card) => Array(card.copies).fill(card.path));
    expect(new Set(faces.map((card) => card.path)).size).toBe(faces.length);
    expect(printed.sort()).toEqual(
      entry.variants
        .map(({ suit, rank }) => `手牌/${entry.name}/${suit}-${rank}`)
        .sort(),
    );
  }
});
test("北地烟熏鸡的八个变体均保留打出和使用效果", () => {
  const variants = cards.filter(
    (c) => c.kind === "手牌" && c.name === "北地烟熏鸡",
  );
  expect(variants.map((c) => c.path)).toEqual([
    "手牌/北地烟熏鸡/黑桃-3",
    "手牌/北地烟熏鸡/黑桃-4",
    "手牌/北地烟熏鸡/黑桃-5",
    "手牌/北地烟熏鸡/黑桃-6",
    "手牌/北地烟熏鸡/黑桃-7",
    "手牌/北地烟熏鸡/黑桃-8",
    "手牌/北地烟熏鸡/黑桃-9",
    "手牌/北地烟熏鸡/黑桃-10",
  ]);
  for (const card of variants) {
    expect(card.copies).toBe(1);
    expect(card.svg).toContain("·打出");
    expect(card.svg).toContain("·使用");
  }
});
test("所有效果完整排入牌面，无法容纳时拒绝截断", () => {
  for (const entry of [...characters, ...hands]) {
    const text = face(fullWidth, entry, entry.variants[0])
      .replace(/<[^>]+>/g, "")
      .replaceAll("\n", "");
    for (const effect of entry.effects) {
      const expected = entry.variants.length
        ? effectText(effect)
        : (effect.skill ?? "") + effect.text;
      expect(text).toContain(expected);
    }
  }
  const sample = characters[0];
  if (!sample) throw new Error("缺少样本角色");
  expect(() =>
    face(fullWidth, {
      ...sample,
      effects: [{ text: "字".repeat(2000) }],
    }),
  ).toThrow("全文超出版面");
});
test("点数牌只用一至五个可遮挡图标，角色长边能容纳两条点数牌", () => {
  expect(sizes.角色[1]).toBeGreaterThanOrEqual(2 * sizes.点数[0]);
  for (const group of ["HP", "AP", "SP"]) {
    const strips = cards.filter((c) => c.path.startsWith(`点数牌/${group}/`));
    expect(strips.map((c) => c.svg.match(/<svg /g)?.length)).toEqual([
      6, 5, 4, 3, 2,
    ]);
    expect(() => marker("点数", group, "6")).toThrow(RangeError);
  }
});
test("模板示意图不依赖角色和手牌条目的排序", () => {
  const files = examples();
  expect(files.get("角色牌/角色牌模板")?.svg).toContain("角色名称");
  expect(files.get("手牌/手牌模板-1")?.svg).toContain("♥");
  expect(files.get("手牌/手牌模板-2")?.svg).toContain("Range");
  expect(files.get("手牌/手牌模板-3")?.svg).toContain("♣");
});
test.each([
  ["点数", 4, 16],
  ["标记", 8, 8],
] as const)(
  "%s牌双面同图，末行空位和裁切线随长边翻转对齐",
  (kind, cols, rows) => {
    const sample = cards
      .filter((c) => c.kind === kind)
      .slice(0, 2)
      .map((c, i) => ({ ...c, copies: 1, svg: String(i) }));
    const [front, back] = sheets(sample);
    if (!front || !back) throw new Error("样张需要正反两面");
    const cells = (page: string) =>
      Array.from(
        page.matchAll(/<div class="cut">(.*?)<\/div>/g),
        (match) => match[1],
      );
    const empty = Array<string>(cols * rows - 2).fill("");
    expect(cells(front)).toEqual(["0", "1", ...empty]);
    expect(cells(back)).toEqual([
      ...empty.slice(0, cols - 2),
      "1",
      "0",
      ...empty.slice(cols - 2),
    ]);
  },
);
test("长边翻转时空位与对应的背面一起按行反序", () => {
  expect(reverseColumns(["A", "B", "C", "D", "", ""], 3)).toEqual([
    "C",
    "B",
    "A",
    "",
    "",
    "D",
  ]);
});
test("窄字符按字宽计，中文术语可跨行，标点不落行首", () => {
  const width = (ch: string) => {
    if (ch === " ") {
      return 0.25;
    }
    if (/[A-Z]/.test(ch)) {
      return 0.5;
    }
    return 1;
  };
  expect(wrap("恢复 HP 一点", 4.5, width)).toEqual(["恢复 HP 一", "点"]);
  expect(wrap("获得【磨损积分】", 5, width)).toEqual(["获得【磨损", "积分】"]);
  expect(wrap("受到伤害，摸牌", 4, width)).toEqual(["受到伤", "害，摸牌"]);
});
test("组件清单按实体副本数分列各类点数牌和标记牌", () => {
  const rows = inventory(cards);
  const counts = new Map(rows.map((row) => [row.label, row]));
  expect(counts.get("角色牌")).toMatchObject({
    count: characters.length * 2,
    detail: `${characters.length} 个角色，每个角色 2 张`,
  });
  for (const group of ["HP 牌", "AP 牌", "SP 牌"])
    expect(counts.get(group)).toMatchObject({
      count: 40,
      detail: "5 种面值，每种面值 8 张",
    });
  expect(counts.get("元素牌")?.count).toBe(56);
  expect(counts.get("积分牌")?.count).toBe(32);
  expect(counts.get("状态牌")).toMatchObject({
    count: 56,
    detail: "7 种状态，每种状态 8 张",
  });
  expect(counts.get("身份牌")?.detail).toContain("反贼 4 张");
  expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(
    cards.reduce((sum, c) => sum + c.copies, 0),
  );
});

test("阅读版内嵌牌面和规则插图，目录指向正文并忽略编辑占位", () => {
  const rules = rulesBook(
    readFileSync("docs/user/rules.md", "utf8"),
    examples(),
  );
  const catalog = archiveBook(
    archive(readFileSync("docs/user/archives.md", "utf8")),
    cards,
  );
  for (const html of [rules, catalog]) {
    expect(html).toContain("<img ");
    expect(html).toContain('src="data:image/svg+xml;base64,');
    expect(html).not.toContain("待定");
    expect(html).not.toContain("generate:");
    const links = [...html.matchAll(/href="#([^"]+)"/g)];
    expect(links.length).toBeGreaterThan(0);
    for (const [, id] of links) {
      if (!id) throw new Error("空锚点");
      expect(html.includes(`id="${decodeURIComponent(id)}"`)).toBe(true);
    }
  }
  expect(catalog.match(/<img /g)).toHaveLength(
    hands.length + characters.length,
  );
  expect(rules.match(/<img /g)).toHaveLength(examples().size);
});

test("封面和 PDF 标题使用转义后的书名，印刷版只保留图鉴链接文字", () => {
  const html = rulesBook(
    '---\ntitle: "甲 & <乙>"\n---\n\n# 章节\n\n[**词条**](archives.md#词条)',
    new Map(),
  );
  expect(html).toContain("<title>甲 &amp; &lt;乙&gt;</title>");
  expect(html).toContain("<h1>甲 &amp; &lt;乙&gt; ");
  expect(html).toContain('href="#章节"');
  expect(html).toContain("<strong>词条</strong>");
  expect(html).not.toContain("archives.md");
});
