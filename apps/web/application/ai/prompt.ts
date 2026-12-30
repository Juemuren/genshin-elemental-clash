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
function block(title: string, source = blocks) {
  const section = source.get(title);
  if (!section) throw new Error(`提示词缺少章节 ${title}`);
  return `${section}\n\n`;
}
// 先按模板分段，再填入用户风格和图鉴，避免把资料中的标题误当成模板边界。
const output = block("输出格式");
const instructions = decisionTemplate.slice(
  0,
  decisionTemplate.indexOf(output),
);
function chatBlock(source: string, title: string, level: number) {
  const [before, startTag, content, endTag, after, extraTag] = source.split(
    /^<!-- (if|endif):chat -->[ \t]*\n*/m,
  );
  if (
    before === undefined ||
    startTag !== "if" ||
    !content ||
    endTag !== "endif" ||
    after === undefined ||
    extraTag !== undefined
  )
    throw new Error(`${title}应包含一对有序的聊天条件标记`);
  block(title, sections(content, level));
  return { enabled: before + content + after, disabled: before + after };
}
const styleSection = chatBlock(instructions, "聊天风格", 2);
const messageSection = chatBlock(output, "聊天消息", 3);
block("决策操作", sections(messageSection.disabled, 3));
const instructionsWithoutChat = styleSection.disabled + messageSection.disabled;
const instructionsWithChat = styleSection.enabled + messageSection.enabled;
const rulesSection = block("游戏规则");
const catalogSection = block("游戏图鉴");
const seatSection = block("本座位信息");
// 将结束围栏留给本次推理，让下一条记录可以直接追加到浏览器会话。
const [historyStart = "", historyEnd = "", extra] =
  block("本座位近期行动").split("{{history}}");
if (!historyStart || !historyEnd || extra !== undefined)
  throw new Error("行动记录应包含一个 {{history}} 占位符");
const supplementSection = block("补充规则");
const visibleSection = block("可见角色");
const currentSection = (
  block("当前决策") + block("当前局面与可选操作")
).trimEnd();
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
  return Array.from(entries)
    .filter(([name]) => names.has(name))
    .map(([, entry]) => entry)
    .join("\n\n");
}

// 引用原文可能自带代码块。外层围栏必须比原文中连续的反引号更长。
function fenceFor(value: string) {
  let length = 3;
  for (const match of value.matchAll(/`{3,}/g))
    length = Math.max(length, match[0].length + 1);
  return "`".repeat(length);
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
      "每摸一张牌消耗 1 AP，结束阶段 AP 回复至上限。结合摸牌预估比较现有手牌能支持的行动、摸到新牌的收益、剩余 AP 的用途和超限弃牌的风险。",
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
  battleStyle: string,
  detail: Detail,
  history?: readonly string[],
  chatStyle?: string,
) {
  const names = new Set<string>();
  function serialize(input: unknown) {
    return JSON.stringify(input, (key, value) => {
      if (key === "instanceId") return undefined;
      if (typeof value === "string") names.add(value);
      return value;
    });
  }
  const { mode, seat, objective, player, ...position } = data.state;
  // 关卡目标固定，只有各任务的完成次数随局面更新。
  const goal =
    typeof objective === "string"
      ? objective
      : JSON.stringify({
          ...objective,
          tasks: objective.tasks.map(({ id, reaction, target }) => ({
            id,
            reaction,
            target,
          })),
        });
  const state = serialize({
    ...position,
    player: { hand: player.hand },
    progress:
      typeof objective === "string"
        ? undefined
        : objective.tasks.map(({ id, count }) => ({ id, count })),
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
  const fields = new Map([
    ["modeName", mode],
    ["battleStyle", battleStyle],
    ["chatStyle", chatStyle ?? ""],
    ["elements", JSON.stringify(elementCodes)],
    ["rules", common],
    ["mode", modes.get(mode) ?? ""],
    ["cards", cards],
    ["reactions", reactions],
    ["statuses", statuses],
    ["points", points],
    ["seat", String(seat)],
    ["objective", goal],
    ["supplement", decision.rules.join("\n\n")],
    ["characters", relevant(characters, visible)],
    ["decision", decision.question],
    ["guidance", decision.guidance],
    ["state", state],
    ["prompt", prompt],
    ["offers", offers],
  ]);
  let fixed =
    chatStyle === undefined ? instructionsWithoutChat : instructionsWithChat;
  let references = "";
  switch (detail) {
    case "full":
      fixed += rulesSection + catalogSection;
      references = visibleSection;
      break;
    case "focused":
      fixed += rulesSection;
      // 此档的图鉴随手牌和候选变化，不能和完整图鉴一样预加载。
      references = supplementSection + catalogSection + visibleSection;
      fields.set("rules", basicRules);
      fields.set("cards", relevant(cardEntries, names));
      fields.set("reactions", relevant(reactionEntries, names));
      fields.set("statuses", relevant(statusEntries, names));
      fields.set("points", relevant(pointEntries, names));
      break;
    case "core":
      fixed += rulesSection;
      fields.set("rules", basicRules);
      fields.set("mode", "");
      break;
    case "minimal":
      break;
    default:
      detail satisfies never;
  }
  function field(key: string) {
    const value = fields.get(key);
    if (value === undefined) throw new Error(`未知提示词占位符 ${key}`);
    return value;
  }
  function fillBlock(source: string) {
    const key = /^```(?:txt|markdown)\n{{(\w+)}}\n```$/m.exec(source)?.[1];
    if (key) {
      const value = field(key);
      if (!value.trim()) return "";
      source = source.replace(/^```/gm, fenceFor(value));
    }
    return source.replace(/{{(\w+)}}/g, (_, key: string) => field(key));
  }
  function fill(part: string) {
    return part
      .split(/(?=^## )/m)
      .map((section) => {
        const [heading, ...items] = section.split(/(?=^### )/m);
        if (!items.length) return fillBlock(section);
        // 省略空小节。没有任何匹配条目时，连同图鉴标题一起省略。
        const content = items.map(fillBlock).join("");
        return content ? fillBlock(heading ?? "") + content : "";
      })
      .join("");
  }
  const knowledge = `${fill(fixed).trimEnd()}\n\n${fill(seatSection)}`;
  const memory = history?.length ? historyStart + history.join("\n") : "";
  const end = memory ? historyEnd : "";
  const body = fill(references + currentSection);
  return {
    prompt: knowledge + memory + end + body,
    ...(history && {
      context: { knowledge, history: memory, historyEnd: end },
    }),
  };
}
