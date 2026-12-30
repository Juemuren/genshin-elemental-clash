import identity from "@gec/data/modes/身份模式";
import { 元素 } from "@gec/dsl/domain";
import type { Advance } from "./card/layout";
import { back, face, handFace, type Kind, marker } from "./card/svg";
import { characters, hands } from "./content/catalog";

export interface Card {
  kind: Kind;
  name: string;
  component: string;
  item: string;
  path: string;
  copies: number;
  svg: string;
}
export const backs = {
  手牌: back("手牌"),
  角色: back("角色"),
  身份: back("身份"),
};
const identities = identity.阵营.划分.身份表;
export function deck(advance: Advance, art?: (image?: string) => string) {
  const cards: Card[] = [];
  for (const entry of hands) {
    if (!entry.variants.length) throw new Error(`缺少变体 ${entry.name}`);
    const image = art?.(entry.image);
    const faces = new Map<string, Card>();
    for (const variant of entry.variants) {
      const name = `${variant.suit}-${variant.rank}`;
      const existing = faces.get(name);
      if (existing) {
        existing.copies++;
        continue;
      }
      faces.set(name, {
        kind: "手牌",
        name: entry.name,
        component: "手牌",
        item: entry.type,
        path: `手牌/${entry.name}/${name}`,
        copies: 1,
        svg: face(advance, entry, variant, image),
      });
    }
    cards.push(...faces.values());
  }
  for (const entry of characters)
    cards.push({
      kind: "角色",
      name: entry.name,
      component: "角色牌",
      item: entry.name,
      path: `角色牌/${entry.name}`,
      copies: 2,
      svg: face(advance, entry, undefined, art?.(entry.image)),
    });
  return [...cards, ...components()];
}

function components() {
  const cards: Card[] = [];
  const rows = Object.values(identities);
  const players = Math.max(...Object.keys(identities).map(Number));
  for (const role of new Set(rows.flatMap((row) => Object.keys(row)))) {
    const copies = Math.max(
      ...rows.map(
        (row) => Object.entries(row).find(([name]) => name === role)?.[1] ?? 0,
      ),
    );
    cards.push({
      kind: "身份",
      name: role,
      component: "身份牌",
      item: role,
      path: `身份牌/${role}`,
      copies,
      svg: marker("身份", "身份牌", role),
    });
  }
  for (const group of ["HP", "AP", "SP"])
    for (const n of [5, 4, 3, 2, 1]) {
      const name = `${group}-${n}`;
      cards.push({
        kind: "点数",
        name,
        component: `${group} 牌`,
        item: String(n),
        path: `点数牌/${group}/${name}`,
        copies: players,
        svg: marker("点数", group, String(n)),
      });
    }
  for (const [group, names] of Object.entries({
    元素牌: 元素,
    积分牌: ["限定", "磨损", "生命", "行动"],
    状态牌: ["濒死", "连环", "燃烧", "石化", "休眠", "冻结", "激发"],
  })) {
    for (const name of names)
      cards.push({
        kind: "标记",
        name,
        component: group,
        item: name,
        path: `标记牌/${group}/${name}`,
        copies: players,
        svg: marker("标记", group, name),
      });
  }
  return cards;
}

export interface Example {
  title: string;
  name: string;
  svg: string;
  template: boolean;
}

export function examples() {
  // 模板占位文本都是全角汉字，不依赖构建机的字体。
  const fullWidth = () => 1;
  const files = new Map<string, Example>();
  for (const { kind, path, component, name, svg } of components()) {
    if (kind === "标记" || kind === "点数")
      files.set(path, {
        title: `${component}模板`,
        name,
        svg,
        template: false,
      });
  }
  function addTemplate(group: string, name: string, svg: string, title = name) {
    files.set(`${group}/${name}`, { title, name, svg, template: true });
  }
  addTemplate("角色牌", "角色牌背面模板", backs.角色);
  addTemplate("手牌", "手牌背面模板", backs.手牌);
  addTemplate(
    "角色牌",
    "角色牌模板",
    face(fullWidth, {
      name: "角色名称",
      type: "势力",
      group: "子势力",
      stats: { hp: "上限", ap: "上限", visions: ["冰"] },
      effects: [
        { skill: "技能", text: "技能效果描述" },
        { skill: "技能", text: "技能效果描述" },
      ],
      variants: [],
    }),
  );
  const variants = [
    ["基本牌", "Cost：费用", { suit: "红桃", rank: "A" }],
    ["装备牌", "Range：范围", { suit: "黑桃", rank: "K" }],
    ["装备牌", "", { suit: "梅花", rank: "Q" }],
  ] as const;
  variants.forEach(([frameType, stat, variant], i) => {
    addTemplate(
      "手牌",
      `手牌模板-${i + 1}`,
      handFace(
        fullWidth,
        {
          name: "卡牌名称",
          type: "类型",
          group: "子类型",
          stats: stat,
          effects: [{ text: "手牌效果描述" }],
          variants: [variant],
        },
        variant,
        "",
        frameType,
      ),
      `手牌模板 ${i + 1}`,
    );
  });
  return files;
}

// 只替换指定标题下紧邻的图片段落，保留手写正文。
// 链接以 docs/user/rules.md 所在目录为基准，阅读版也用它匹配内嵌插图。
export function exampleLink(path: string) {
  return `../../assets/cards/examples/${path}.svg`;
}

export function rulesWithImages(source: string, files: Map<string, Example>) {
  const sections = new Map<string, string[]>();
  for (const [path, { title, name }] of files) {
    const lines = sections.get(title) ?? [];
    lines.push(`![${name}](${exampleLink(path)})`);
    sections.set(title, lines);
  }
  let result = source;
  for (const [title, lines] of sections) {
    const heading = `##### ${title}\n\n`;
    const parts = result.split(heading);
    if (parts.length !== 2 || !parts[1]?.startsWith("!["))
      throw new Error(`无法定位规则插图 ${title}`);
    result =
      parts[0] +
      heading +
      lines.join("\n") +
      "\n" +
      parts[1].replace(/^(?:!\[.*\n)+/, "");
  }
  return result;
}
