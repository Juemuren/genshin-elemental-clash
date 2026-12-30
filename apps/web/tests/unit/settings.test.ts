import { expect, test } from "vitest";
import { parseSettings } from "../../src/application/settings";

const defaults = {
  mctsBot: false,
  mctsProfile: { depth: 5, iterations: 12, seconds: 1, exploration: 1.5 },
  llmBot: false,
  llmProvider: "none",
  llmProfile: {
    context: "auto",
    memory: true,
    battleStyle: "sport",
    customBattleStyle: "",
    testPrompt: "",
    chat: false,
    chatStyle: "friendly",
    customChatStyle: "",
    testSchema: "",
  },
  llmTimeout: "30",
  ratio: "auto",
  landscape: true,
  autoSelectTarget: true,
  bossKey: {
    enabled: false,
    shortcut: "Ctrl+Backquote",
    target: "microsoft",
    custom: "",
    replace: true,
  },
  keyboard: false,
  gamepad: false,
  hints: "none",
};

test("设置缺失时使用默认值", () => {
  expect(parseSettings(() => null)).toEqual(defaults);
});

test("旧版自定义对战风格不会覆盖聊天风格", () => {
  const settings = parseSettings((key) =>
    key === "llm-profile"
      ? JSON.stringify({
          style: "custom",
          custom: "稳健反击",
          chatStyle: "custom",
          customChat: "惜字如金",
        })
      : null,
  );
  expect(settings.llmProfile).toMatchObject({
    battleStyle: "custom",
    customBattleStyle: "稳健反击",
    chatStyle: "custom",
    customChatStyle: "惜字如金",
  });
});

test.each([
  ["match", true],
  ["static", false],
  ["independent", false],
  [false, false],
] as const)("读取对局记忆设置 %s", (memory, enabled) => {
  const settings = parseSettings((key) =>
    key === "llm-profile" ? JSON.stringify({ memory }) : null,
  );
  expect(settings.llmProfile.memory).toBe(enabled);
});

test("按存储键读取并解析已保存的设置", () => {
  const stored: Record<string, string> = {
    "advanced-bot": "true",
    "bot-timeout": "60",
    "bot-provider": "browser",
    "display-ratio": "20:9",
    "display-landscape": "false",
    "auto-select-target": "false",
    "control-keyboard": "true",
    "control-gamepad": "true",
    "control-hints": "gamepad",
  };
  expect(parseSettings((key) => stored[key] ?? null)).toEqual({
    ...defaults,
    llmBot: true,
    llmProvider: "browser",
    llmProfile: defaults.llmProfile,
    llmTimeout: "60",
    ratio: "20:9",
    landscape: false,
    autoSelectTarget: false,
    keyboard: true,
    gamepad: true,
    hints: "gamepad",
  });
});

test("未知取值回退到默认值", () => {
  expect(parseSettings(() => "unknown")).toEqual(defaults);
  expect(
    parseSettings((key) => (key === "display-ratio" ? "40:9" : null)),
  ).toEqual(defaults);
});

test("损坏的工作台配置不会阻止加载设置", () => {
  for (const raw of ["{", '{"sampling":{"topK":0,"temperature":-1}}']) {
    const settings = parseSettings((key) =>
      key === "bot-profile" ? raw : null,
    );
    expect(settings.llmProfile).toEqual(defaults.llmProfile);
  }
});

test("搜索设置独立启用，损坏的字段按项恢复", () => {
  const values: Record<string, string> = {
    "mcts-bot": "true",
    "mcts-profile": '{"iterations":64,"depth":-1,"seconds":2,"exploration":0}',
  };
  expect(parseSettings((key) => values[key] ?? null)).toMatchObject({
    llmBot: false,
    mctsBot: true,
    mctsProfile: { iterations: 64, depth: 5, seconds: 2, exploration: 1.5 },
  });
});

test("LLM 新设置优先于旧开关和模型配置", () => {
  const storage: Record<string, string> = {
    "advanced-bot": "true",
    "llm-bot": "false",
    "bot-provider": "browser",
    "llm-provider": "remote",
  };
  expect(parseSettings((key) => storage[key] ?? null)).toMatchObject({
    llmBot: false,
    llmProvider: "remote",
  });
});
