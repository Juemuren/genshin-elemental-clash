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
const decisionTemplate = template.trim().replaceAll("\r", "");
const blocks = sections(decisionTemplate, 2);
function block(title: string) {
  const section = blocks.get(title);
  if (!section) throw new Error(`提示词缺少章节 ${title}`);
  return `${section}\n\n`;
}
const historySection = block("本座位近期行动");
const seatSection = block("本座位信息");
const currentTemplate = decisionTemplate.replace(historySection, "");
const sharedTemplate = currentTemplate.replace(seatSection, "");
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

type PromptData = Pick<DecisionRequest, "state" | "prompt"> & {
  offers: readonly DecisionRequest["offers"][number][];
};

function drawOptions(data: PromptData) {
  return {
    prompt: { kind: "draw" as const },
    offers: data.offers.map(({ action }) => {
      if (action.kind !== "draw") return { action };
      const { fighter, handCount } = data.state.player;
      const remainingAP = fighter.ap - action.count;
      const handLimit = fighter.hp + remainingAP;
      const after = handCount + action.count;
      return {
        action,
        preview: {
          handCount: after,
          remainingAP,
          handLimit,
          overflow: Math.max(0, after - handLimit),
        },
      };
    }),
  };
}

function originalOptions({ prompt, offers }: PromptData) {
  return { prompt, offers };
}

const decisions = {
  draw: {
    question: "摸几张牌",
    guidance:
      "每摸一张牌消耗 1 AP，结束阶段 AP 回复至上限。比较现有手牌能支持的行动、摸到新牌的收益和剩余 AP 的用途。每个选项的 preview 显示摸牌后的手牌数、剩余 AP、持牌上限和超限张数，尚未考虑后续出牌。",
    rules: [],
    options: drawOptions,
  },
  play: {
    question: "采取什么行动或是否结束出牌",
    guidance:
      "比较可选目标和行动顺序。考虑本次行动后还能做什么，以及现在结束出牌能保留哪些手牌和应对手段。",
    rules: [topics.get("距离与攻击范围")],
    options: originalOptions,
  },
  discard: {
    question: "弃置哪些牌",
    guidance:
      "比较保留不同手牌组合的价值。考虑其他玩家行动时可能需要的响应牌，以及下回合能用上的牌和技能。",
    rules: [],
    options: originalOptions,
  },
  answer: {
    question: "如何响应当前请求",
    guidance:
      "先判断这次请求会影响谁，再比较各个选项的后果和代价。如果可以放弃响应，也考虑放弃后会发生什么。",
    rules: [topics.get("阵亡")],
    options: originalOptions,
  },
} satisfies Record<
  DecisionRequest["prompt"]["kind"],
  {
    question: string;
    guidance: string;
    rules: readonly (string | undefined)[];
    options: (data: PromptData) => {
      prompt: Pick<PromptData["prompt"], "kind">;
      offers: readonly Pick<PromptData["offers"][number], "action">[];
    };
  }
>;

export function renderPrompt(
  data: PromptData,
  style: string,
  detail: Detail,
  history?: readonly string[],
) {
  const names = new Set<string>();
  function serialize(input: unknown) {
    return JSON.stringify(input, (key, value) => {
      if (key === "instanceId") return undefined;
      if (typeof value === "string") names.add(value);
      return value;
    });
  }
  // 自己的公开属性已经在 fighters[seat]，只补充私有手牌。
  const state = serialize({
    ...data.state,
    player: { hand: data.state.player.hand },
  });
  const decision = decisions[data.prompt.kind];
  const options = decision.options(data);
  const prompt = serialize(options.prompt);
  const offers = serialize(options.offers);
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
  const { seat, objective, mode } = data.state;
  const fields = new Map([
    ["seat", String(seat)],
    [
      "objective",
      typeof objective === "string" ? objective : JSON.stringify(objective),
    ],
    ["modeName", mode],
    ["decision", decision.question],
    ["guidance", decision.guidance],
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
    ["history", history?.join("\n\n") ?? ""],
  ]);
  let source = history ? sharedTemplate : currentTemplate;
  let boundary = "## 当前决策";
  let supplement = "";
  switch (detail) {
    case "full":
      boundary = "## 可见角色";
      break;
    case "focused":
      boundary = "## 游戏图鉴";
      fields.set("rules", basicRules);
      supplement = decision.rules.join("\n\n");
      fields.set("cards", relevant(cardEntries, names));
      fields.set("reactions", relevant(reactionEntries, names));
      fields.set("statuses", relevant(statusEntries, names));
      fields.set("points", relevant(pointEntries, names));
      break;
    case "core":
      fields.set("rules", basicRules);
      fields.set("mode", "略");
      source = source.replace(/^## 游戏图鉴[\s\S]*?(?=^## 当前决策)/m, "");
      break;
    case "minimal":
      source = source.replace(/^## 游戏规则[\s\S]*?(?=^## 当前决策)/m, "");
      break;
    default:
      detail satisfies never;
  }
  function fill(part: string) {
    return part.replace(/{{(\w+)}}/g, (_, key: string) => {
      const value = fields.get(key);
      if (value === undefined) throw new Error(`未知提示词占位符 ${key}`);
      return value;
    });
  }
  // 在填入风格和图鉴之前切分模板，避免把动态文本中的同名标题当成边界。
  const split = source.indexOf(boundary);
  if (split < 0) throw new Error(`提示词缺少章节 ${boundary}`);
  const knowledge = fill(source.slice(0, split));
  const body =
    (history ? fill(seatSection) : "") +
    (supplement ? `${supplement}\n\n` : "") +
    fill(source.slice(split));
  const memory = history?.length ? fill(historySection) : "";
  return {
    prompt: knowledge + memory + body,
    ...(history && { context: { knowledge, history: memory } }),
  };
}
