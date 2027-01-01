import type { GameEvent } from "@gec/engine/types";
import { createInstance } from "i18next";
import { expect, test } from "vitest";
import { formatMessage } from "../../src/game/messages";
import { zhCN } from "../../src/game/messages/locales/zh-CN";
import { fixed } from "../../src/locales/resources";
import { logRows } from "../../src/pages/Match/Log/logRows";

test("记录、提示和选项分组维护模板，句中不用实体分隔符", () => {
  const seen = new Set<string>();
  for (const group of ["events", "prompts", "options"] as const) {
    for (const [key, value] of Object.entries(zhCN.messages[group])) {
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
      expect(value, `${group}.${key}`).not.toMatch(/[·\r\n]/);
    }
  }
});

test("结算原因、操作提示和选项按消息类型插值", async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: "zh-CN",
    resources: { "zh-CN": { translation: { ...zhCN, ...fixed } } },
  });
  const t = i18n.t.bind(i18n);
  expect(
    formatMessage(t, {
      kind: "attached",
      character: { seat: 0, id: "琴" },
      element: "pyro",
    }),
  ).toBe("琴附着火元素");
  expect(
    formatMessage(t, {
      kind: "finished",
      result: "draw",
      reason: { kind: "truce" },
    }),
  ).toBe("议和达成，本局平局");
  expect(formatMessage(t, { kind: "deckSplit", top: 2, bottom: 3 })).toBe(
    "将 2 张放在牌堆顶，3 张放在牌堆底",
  );
  expect(formatMessage(t, { kind: "selectCards", skill: "黎明" })).toBe("黎明");
  expect(formatMessage(t, { kind: "selectCards", card: "闪避" })).toBe("闪避");
  expect(formatMessage(t, { kind: "selectCards" })).toBe("请选择牌");
  expect(formatMessage(t, { kind: "chooseSkillTarget", skill: "黎明" })).toBe(
    "请为黎明选择目标",
  );
  expect(
    formatMessage(t, {
      kind: "skillTargetOption",
      skill: "黎明",
      characters: ["琴"],
    }),
  ).toBe("对琴发动黎明");
});

test("重复发动、插入响应和继续结算按当前回放进度展示", async () => {
  const character = { seat: 0, id: "珊瑚宫心海" };
  const opponent = { seat: 1, id: "木桩" };
  const header: GameEvent = {
    id: 1,
    seats: [0],
    message: { kind: "skillActivated", character, skill: "智谋" },
  };
  const gain: GameEvent = {
    id: 4,
    activationId: 1,
    seats: [0, 1],
    message: {
      kind: "skillCardsGained",
      character,
      opponent,
      skill: "智谋",
      count: 1,
      materials: [{ id: 3, kind: "闪避", rank: 1, suit: "diamond" }],
    },
  };
  const events: GameEvent[] = [
    header,
    {
      id: 2,
      activationId: 1,
      message: { kind: "skillActivated", skill: "反击", character: opponent },
    },
    {
      id: 3,
      activationId: 2,
      message: { kind: "healed", character: opponent, amount: 1 },
    },
    gain,
    { ...header, id: 5 },
    { ...gain, id: 6, activationId: 5 },
  ];
  for (let end = 1; end <= events.length; end++) {
    const prefix = events.slice(0, end);
    expect(logRows(prefix).map((row) => row.event)).toEqual(prefix);
  }
  const rows = logRows(events);
  expect(rows.map((row) => row.continued?.id)).toEqual([
    undefined,
    undefined,
    undefined,
    1,
    undefined,
    undefined,
  ]);
  expect(rows.filter((row) => row.heading).map((row) => row.id)).toEqual([
    1, 2, 5,
  ]);
  expect(
    logRows([header, { ...gain, activationId: undefined }]).at(-1)?.child,
  ).toBe(false);
  const i18n = createInstance();
  await i18n.init({
    lng: "zh-CN",
    resources: { "zh-CN": { translation: { ...zhCN, ...fixed } } },
  });
  const t = i18n.t.bind(i18n);
  const render = (compact = false) =>
    formatMessage(t, gain.message, undefined, undefined, compact);
  expect(render(rows.at(-1)?.compact)).toContain("木桩获得 1 张牌");
  expect(render(rows.at(-1)?.compact)).not.toContain("智谋");
  expect(render(logRows(events, 1).at(-1)?.compact)).toBe(render());
  expect(render()).toContain("珊瑚宫心海发动智谋，木桩获得 1 张牌");
  expect(render()).toContain("闪避");
});

test("转化打出仅在发动标题下省略来源", async () => {
  const character = { seat: 0, id: "神里凝华" };
  const skill = "茶艺";
  const material = {
    id: 1,
    kind: "北地烟熏鸡",
    rank: 1,
    suit: "diamond",
  } as const;
  const header: GameEvent = {
    id: 1,
    message: { kind: "skillActivated", character, skill },
  };
  const response: GameEvent = {
    id: 2,
    activationId: 1,
    message: {
      kind: "convertedResponse",
      character,
      skill,
      materials: [material],
      face: { ...material, kind: "甜甜花酿鸡" },
    },
  };
  const i18n = createInstance();
  await i18n.init({
    lng: "zh-CN",
    resources: { "zh-CN": { translation: { ...zhCN, ...fixed } } },
  });
  const render = (events: GameEvent[]) =>
    formatMessage(
      i18n.t.bind(i18n),
      response.message,
      undefined,
      undefined,
      logRows(events).at(-1)?.compact,
    );
  expect(render([header, response])).toMatch(
    /^将.*北地烟熏鸡.*当作.*甜甜花酿鸡.*打出$/,
  );
  expect(render([response])).toContain("发动茶艺");
});
