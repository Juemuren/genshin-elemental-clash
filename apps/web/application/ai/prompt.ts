import type { DecisionRequest } from "@gec/controllers";
import { elementCodes, elementName } from "@gec/dsl/encoding";
import archives from "../../../../docs/user/archives.md?raw";
import rules from "../../../../docs/user/rules.md?raw";
import type { contextLevels } from "../settings";
import template from "./prompt.md?raw";

function sections(source: string, level: number) {
  const heading = "#".repeat(level);
  const entries = new Map<string, string>();
  for (const block of source
    .replaceAll("\r", "")
    .split(new RegExp(`(?=^#{1,${level}} )`, "m"))) {
    if (!block.startsWith(`${heading} `)) continue;
    const title = block.slice(level + 1).split(/\r?\n/, 1)[0];
    if (title) entries.set(title, block.trim());
  }
  return entries;
}

const chapters = sections(rules, 1);
const general = chapters.get("通用规则") ?? "";
const modes = sections(chapters.get("特殊规则") ?? "", 2);
// 跳过卡牌模板和示意图，保留从卡牌用法开始的全部通用规则。
const start = general.search(/^### 卡牌的用法$/m);
if (start < 0) throw new Error("通用规则缺少卡牌的用法");
const common = general
  .slice(start)
  .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
  .replace(/ +/g, " ");

const catalog = sections(archives, 1);
function chapter(name: string) {
  const entry = catalog.get(name);
  if (!entry) throw new Error(`图鉴缺少章节：${name}`);
  return entry.slice(entry.indexOf("\n")).trim();
}

const cards = chapter("手牌").replace(/^(\d+ 张)（.*）$/gm, "$1");
const characters = sections(chapter("角色"), 4);
const reactions = chapter("元素反应");
const statuses = chapter("状态");
const points = chapter("积分");

const cardEntries = sections(cards, 4);
const reactionEntries = sections(reactions, 2);
const statusEntries = sections(statuses, 2);
const pointEntries = sections(points, 2);
const combinations = Array.from(
  common.matchAll(/^\| ([^|]+) \| (\S+反应) \|$/gm),
);
const topics = sections(common, 3);
const basicRules = [sections(common, 5).get("手牌区"), topics.get("回合")].join(
  "\n\n",
);

function relevant(entries: Map<string, string>, names: Set<string>) {
  return (
    Array.from(entries)
      .filter(([name]) => names.has(name))
      .map(([, entry]) => entry)
      .join("\n\n") || "略"
  );
}

export type Detail = (typeof contextLevels)[number];

export function renderPrompt(
  data: Pick<DecisionRequest, "state" | "prompt"> & {
    offers: readonly DecisionRequest["offers"][number][];
  },
  style: string,
  detail: Detail,
) {
  const names = new Set<string>();
  function serialize(input: unknown) {
    return JSON.stringify(input, (key, value) => {
      if (key === "instanceId") return undefined;
      if (typeof value === "string") names.add(value);
      return value;
    });
  }
  const state = serialize(data.state);
  const prompt = serialize(data.prompt);
  const offers = serialize(data.offers);
  const visible = new Set<string>();
  for (const { character, deputy, fighter } of data.state.fighters) {
    if (character) visible.add(character);
    if (deputy) visible.add(deputy);
    for (const [point, count] of Object.entries(fighter.points)) {
      if (count) names.add(point);
    }
    if (fighter.aura) {
      const aura = elementName(fighter.aura);
      for (const [, pair, reaction] of combinations) {
        if (reaction && pair?.includes(aura)) names.add(reaction);
      }
    }
  }
  const extra = {
    draw: [],
    discard: [],
    play: [topics.get("距离与攻击范围")],
    answer: [topics.get("阵亡")],
  }[data.prompt.kind];
  const { seat, objective, mode } = data.state;
  const decision = {
    draw: "摸几张牌",
    play: "采取什么行动或是否结束出牌",
    discard: "弃置哪些牌",
    answer: "如何响应当前请求",
  }[data.prompt.kind];
  const fields = new Map([
    ["seat", String(seat)],
    [
      "objective",
      typeof objective === "string" ? objective : JSON.stringify(objective),
    ],
    ["modeName", mode],
    ["decision", decision],
    ["style", style],
    ["rules", common],
    ["elements", JSON.stringify(elementCodes)],
    ["mode", modes.get(mode) ?? ""],
    ["cards", cards],
    ["reactions", reactions],
    ["statuses", statuses],
    ["points", points],
    ["characters", relevant(characters, visible)],
    ["state", state],
    ["prompt", prompt],
    ["offers", offers],
  ]);
  let source = template.trim();
  if (detail === "focused") {
    fields.set("rules", [basicRules, ...extra].join("\n\n"));
    fields.set("cards", relevant(cardEntries, names));
    fields.set("reactions", relevant(reactionEntries, names));
    fields.set("statuses", relevant(statusEntries, names));
    fields.set("points", relevant(pointEntries, names));
  }
  if (detail === "core") {
    fields.set("rules", basicRules);
    fields.set("mode", "略");
    source = source.replace(/^## 游戏图鉴[\s\S]*?(?=^## 当前决策)/m, "");
  }
  if (detail === "minimal") {
    source = source.replace(/^## 游戏规则[\s\S]*?(?=^## 当前决策)/m, "");
  }
  return source.replace(/{{(\w+)}}/g, (_, key: string) => {
    const value = fields.get(key);
    if (value === undefined) throw new Error(`未知提示词占位符 ${key}`);
    return value;
  });
}
