import { expect, test } from "vitest";
import { parseSettings } from "../../application/settings";

const defaults = {
  mctsBot: false,
  mctsProfile: { depth: 5, iterations: 12, seconds: 1, exploration: 1.5 },
  advancedBot: false,
  botProvider: "none",
  botProfile: {
    context: "auto",
    style: "sport",
    custom: "",
    testPrompt: "",
    testSchema: "",
  },
  botTimeout: "30",
  ratio: "auto",
  landscape: true,
  autoSelectTarget: true,
  keyboard: false,
  gamepad: false,
  hints: "none",
};

test("设置缺失时使用默认值", () => {
  expect(parseSettings(() => null)).toEqual(defaults);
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
    advancedBot: true,
    botProvider: "browser",
    botProfile: defaults.botProfile,
    botTimeout: "60",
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
    expect(settings.botProfile).toEqual(defaults.botProfile);
  }
});

test("搜索设置独立启用，损坏的字段按项恢复", () => {
  const values: Record<string, string> = {
    "mcts-bot": "true",
    "mcts-profile": '{"iterations":64,"depth":-1,"seconds":2,"exploration":0}',
  };
  expect(parseSettings((key) => values[key] ?? null)).toMatchObject({
    advancedBot: false,
    mctsBot: true,
    mctsProfile: { iterations: 64, depth: 5, seconds: 2, exploration: 1.5 },
  });
});
