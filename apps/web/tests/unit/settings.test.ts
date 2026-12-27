import { expect, test } from "vitest";
import { parseSettings } from "../../application/settings";

const defaults = {
  advancedBot: false,
  botProvider: "none",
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
    advancedBot: true,
    botProvider: "browser",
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
