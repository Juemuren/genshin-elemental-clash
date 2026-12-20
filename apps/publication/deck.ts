import identity from "@gec/data/modes/身份模式";
import { 元素 } from "@gec/dsl/domain";
import type { Advance } from "./card/layout";
import { back, face, handFace, type Kind, marker } from "./card/svg";
import { characters, hands } from "./content/catalog";

export interface Card {
  kind: Kind;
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
    for (const v of new Set(entry.variants))
      cards.push({
        kind: "手牌",
        component: "手牌",
        item: entry.type,
        path: `手牌/${entry.name}/${v}`,
        copies: entry.variants.filter((x) => x === v).length,
        svg: face(advance, entry, v, image),
      });
  }
  for (const entry of characters)
    cards.push({
      kind: "角色",
      component: "角色牌",
      item: entry.name,
      path: `角色牌/${entry.name}`,
      copies: 2,
      svg: face(advance, entry, "", art?.(entry.image)),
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
      component: "身份牌",
      item: role,
      path: `身份牌/${role}`,
      copies,
      svg: marker("身份", "身份牌", role),
    });
  }
  for (const group of ["HP", "AP", "SP"])
    for (const n of [5, 4, 3, 2, 1]) {
      cards.push({
        kind: "点数",
        component: `${group} 牌`,
        item: String(n),
        path: `点数牌/${group}/${group}-${n}`,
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
        component: group,
        item: name,
        path: `标记牌/${group}/${name}`,
        copies: players,
        svg: marker("标记", group, name),
      });
  }
  return cards;
}

export function examples() {
  // 模板占位文本都是全角汉字，不依赖构建机的字体。
  const fullWidth = () => 1;
  const cards = components();
  const files = new Map<string, string>();
  for (const c of cards)
    if (c.kind === "标记" || c.kind === "点数") files.set(c.path, c.svg);
  files.set("角色牌/角色牌背面模板", backs.角色);
  files.set("手牌/手牌背面模板", backs.手牌);
  files.set(
    "角色牌/角色牌模板",
    face(fullWidth, {
      name: "角色名称",
      type: "势力",
      group: "子势力",
      stats: ["HP：上限", "AP：上限", "属性：冰"],
      effects: ["【技能】：技能效果描述", "【技能】：技能效果描述"],
      variants: [],
    }),
  );
  const variants = [
    ["基本牌", "Cost：费用", "红桃A"],
    ["装备牌", "Range：范围", "黑桃K"],
    ["装备牌", "", "梅花Q"],
  ];
  variants.forEach(([frameType, stat, variant], i) => {
    files.set(
      `手牌/手牌模板${i + 1}`,
      handFace(
        fullWidth,
        {
          name: "卡牌名称",
          type: "类型",
          group: "子类型",
          stats: [stat],
          effects: ["手牌效果描述"],
          variants: [variant],
        },
        variant,
        "",
        frameType,
      ),
    );
  });
  return files;
}

// 只替换指定标题下紧邻的图片段落，保留手写正文。
export function rulesWithImages(source: string, files: Map<string, string>) {
  const sections = new Map<string, string[]>();
  for (const path of files.keys()) {
    const [kind, group] = path.split("/");
    const name = path.split("/").at(-1);
    let title: string;
    if (kind === "角色牌" || kind === "手牌") {
      title = group;
    } else if (kind === "点数牌") {
      title = `${group}牌模板`;
    } else {
      title = `${group}模板`;
    }
    const lines = sections.get(title) ?? [];
    lines.push(`![${name}](../../assets/cards/examples/${path}.svg)`);
    sections.set(title, lines);
  }
  let result = source;
  for (const [title, lines] of sections) {
    const heading = `##### ${title}\n\n`;
    const parts = result.split(heading);
    if (parts.length !== 2 || !parts[1].startsWith("!["))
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
