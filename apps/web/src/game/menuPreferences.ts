export const ratios = {
  "4:3": 960,
  "3:2": 1080,
  "16:10": 1152,
  "16:9": 1280,
  "2:1": 1440,
  "20:9": 1600,
  "21:9": 1680,
} as const;

export const defaultViewport = { ratio: "auto", landscape: true } as const;

export const menuSettingKeys = {
  ratio: "display-ratio",
  landscape: "display-landscape",
  bossKey: "boss-key",
  keyboard: "control-keyboard",
  gamepad: "control-gamepad",
  hints: "control-hints",
} as const;
