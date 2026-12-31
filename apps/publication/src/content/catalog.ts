import {
  cardTemplates,
  characterTemplates,
  skillTemplates,
} from "@gec/data/templates";
import { pointTemplates } from "@gec/data/templates/points";
import { reactionTemplates } from "@gec/data/templates/reactions";
import { statusTemplates } from "@gec/data/templates/statuses";
import { frontMatter } from "@gec/markdown";
import GithubSlugger from "github-slugger";
import { order } from "./order";

function skills(names: readonly string[]) {
  return names.map((name) => {
    const skill = skillTemplates.get(name);
    if (!skill?.描述) throw new Error(`缺少技能描述 ${name}`);
    return { skill: name, text: skill.描述 };
  });
}

export interface Effect {
  skill?: string;
  text: string;
}

export function effectText({ skill, text }: Effect) {
  return skill ? `【${skill}】：${text}` : text;
}

export interface Variant {
  suit: string;
  rank: string;
}

export interface Entry {
  name: string;
  image?: string;
  type: string;
  group: string;
  stats: string | { hp: string; ap: string; visions: string[] };
  effects: Effect[];
  variants: Variant[];
}

export const characters: Entry[] = Array.from(
  characterTemplates.values(),
  (c) => ({
    name: c.名称,
    image: c.图片,
    type: c.势力,
    group: c.子势力,
    stats: {
      hp: String(c.生命点数上限),
      ap: String(c.行动点数上限),
      visions: [c.神之眼属性].flat(),
    },
    effects: skills(c.技能),
    variants: [],
  }),
);

export const hands: Entry[] = Array.from(cardTemplates.values(), (c) => {
  let stats = "";
  if ("费用" in c) stats = `Cost：${c.费用}`;
  else if ("攻击范围" in c) stats = `Range：${c.攻击范围}`;
  return {
    name: c.名称,
    image: c.图片,
    type: c.类型,
    group: c.子类型,
    stats,
    effects:
      "技能" in c
        ? skills(c.技能)
        : (["打出", "使用"] as const).flatMap((key) => {
            const action = c[key];
            if (!action) return [];
            if (!action.描述) return [];
            return (
              c.使用?.描述 && c.打出?.描述
                ? `·${key}：${action.描述}`
                : action.描述
            )
              .split("\n\n")
              .map((text) => ({ text }));
          }),
    variants: c.变体.map((v) => ({ suit: v.花色, rank: v.点数 })),
  };
});

function groups(entries: Entry[], key: "type" | "group", preferred: string[]) {
  const map = new Map<string, Entry[]>();
  for (const item of preferred) map.set(item, []);
  for (const entry of entries) {
    const values = map.get(entry[key]) ?? [];
    values.push(entry);
    map.set(entry[key], values);
  }
  return map;
}
function ordered(entries: Entry[], names: readonly string[]) {
  const pending = new Map(entries.map((entry) => [entry.name, entry]));
  const result = names.map((name) => {
    const item = pending.get(name);
    if (!item) throw new Error(`图鉴条目重复、缺失或分类不符：${name}`);
    pending.delete(name);
    return item;
  });
  return [...result, ...pending.values()];
}
export function archive() {
  const toc: string[] = [],
    body: string[] = [];
  const slugger = new GithubSlugger();
  function heading(level: number, name: string) {
    toc.push(`${"  ".repeat(level - 1)}- [${name}](#${slugger.slug(name)})`);
    body.push(`${"#".repeat(level)} ${name}`);
  }
  for (const [section, items] of [
    ["手牌", hands],
    ["角色", characters],
  ] as const) {
    heading(1, section);
    const branch: Record<string, Record<string, readonly string[]>> = order[
      section
    ];
    for (const [type, entries] of groups(items, "type", Object.keys(branch))) {
      const subgroups = branch[type] ?? {};
      const empty: string[] = [];
      heading(2, type);
      for (const [group, list] of groups(
        entries,
        "group",
        Object.keys(subgroups),
      )) {
        if (!list.length && !subgroups[group]?.length) {
          empty.push(group);
          continue;
        }
        heading(3, group);
        for (const entry of ordered(list, subgroups[group] ?? [])) {
          heading(4, entry.name);
          const { stats } = entry;
          if (typeof stats === "string") {
            if (stats) body.push(stats);
          } else {
            body.push(
              `HP：${stats.hp}`,
              `AP：${stats.ap}`,
              `属性：${stats.visions.join("/")}`,
            );
          }
          body.push(...entry.effects.map(effectText));
          if (entry.variants.length) {
            const variants = entry.variants.map(
              ({ suit, rank }) => `${suit} ${rank}`,
            );
            body.push(`${variants.length} 张（${variants.join("，")}）`);
          }
        }
      }
      // 保留图鉴中的编辑占位，已有角色的地区自动转入正文。
      if (type === "原神") {
        if (empty.length)
          body.push(
            "<!--",
            ...empty.map(
              (group) => `### ${group}\n\n#### 待定\n\nHP：\n\nAP：\n\n属性：`,
            ),
            "-->",
          );
      }
    }
  }
  for (const [section, templates] of [
    ["元素反应", reactionTemplates],
    ["状态", statusTemplates],
    ["积分", pointTemplates],
  ] as const) {
    heading(1, section);
    for (const { 名称, 描述 } of Object.values(templates)) {
      heading(2, 名称);
      for (const paragraph of 描述.split("\n\n")) {
        if (/^.+反应情况 \d+$/.test(paragraph)) heading(3, paragraph);
        else body.push(paragraph);
      }
    }
  }
  return `${[frontMatter("原神杀 · 游戏图鉴"), toc.join("\n"), ...body].join("\n\n")}\n`;
}
