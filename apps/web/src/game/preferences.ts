import { z } from "zod";
import { samplingModes, samplingSchema } from "./ai/model";
import { defaultViewport, menuSettingKeys, ratios } from "./menuPreferences";

export const contextLevels = ["full", "focused", "core", "minimal"] as const;
export const workbenchChoices = {
  effort: {
    values: ["default", "disabled", "low", "medium", "high", "xhigh", "max"],
  },
  servicePreset: { values: ["deepseek", "openai", "ollama", "customApi"] },
  context: { values: ["auto", ...contextLevels] },
  chatStyle: { values: ["friendly", "witty", "calm", "custom"] },
  battleStyle: {
    values: ["sport", "business", "offensive", "defensive", "custom"],
  },
  example: {
    values: ["draw", "discard", "play", "answer", "sample", "custom"],
  },
  sampling: { values: ["default", ...samplingModes] },
} as const;

const profile = z.object({
  context: z.enum(workbenchChoices.context.values).catch("auto"),
  // 旧版只有 match 会带入行动记录。
  memory: z.preprocess(
    (value) => (value === "static" || value === "independent" ? false : value),
    z.boolean().catch(true),
  ),
  battleStyle: z.enum(workbenchChoices.battleStyle.values).default("sport"),
  chat: z.boolean().catch(false),
  chatStyle: z.enum(workbenchChoices.chatStyle.values).catch("friendly"),
  customChatStyle: z.string().catch(""),
  customBattleStyle: z.string().default(""),
  sampling: samplingSchema.optional(),
  testPrompt: z.string().default(""),
  testSchema: z.string().default(""),
});
const storedProfile = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      try {
        const saved: unknown = JSON.parse(value);
        // 读取风格字段改名前保存的工作台设置。
        if (
          saved &&
          typeof saved === "object" &&
          "style" in saved &&
          !("battleStyle" in saved)
        ) {
          return {
            ...saved,
            battleStyle: saved.style,
            customChatStyle:
              "customChat" in saved ? saved.customChat : undefined,
            customBattleStyle: "custom" in saved ? saved.custom : undefined,
          };
        }
        return saved;
      } catch {
        return {};
      }
    }
    return {};
  },
  profile.catch(() => profile.parse({})),
);

const ratioKeys = Object.keys(ratios) as (keyof typeof ratios)[];
const ratioValues = ["auto", ...ratioKeys] as const;
const hintValues = ["none", "auto", "keyboard", "gamepad"] as const;

function spec<S extends z.ZodType>(key: string, schema: S) {
  return { key, schema };
}

function enumSpec<const V extends readonly string[]>(
  key: string,
  values: V,
  fallback: NoInfer<V[number]>,
) {
  return { ...spec(key, z.enum(values).catch(fallback)), values };
}

export const searchOptions = {
  depth: [1, 3, 5, 8, 12, 16, 24],
  iterations: [4, 8, 12, 16, 32, 64, 128, 256, 512],
  seconds: [0.5, 1, 2, 3, 5, 10],
  exploration: [0.5, 1, 1.5, 2, 2.5, 3],
} as const;
export const searchDefaults = {
  depth: 5,
  iterations: 12,
  seconds: 1,
  exploration: 1.5,
} as const;
const searchProfile = z.object({
  depth: z.literal(searchOptions.depth).catch(searchDefaults.depth),
  iterations: z
    .literal(searchOptions.iterations)
    .catch(searchDefaults.iterations),
  seconds: z.literal(searchOptions.seconds).catch(searchDefaults.seconds),
  exploration: z
    .literal(searchOptions.exploration)
    .catch(searchDefaults.exploration),
});
export type SearchProfile = z.output<typeof searchProfile>;
export const bossTarget = {
  values: [
    "microsoft",
    "google",
    "tencent",
    "feishu",
    "wps",
    "custom",
  ] as const,
};
const bossTargets = {
  microsoft: "https://www.microsoft365.com/",
  google: "https://docs.google.com/document/",
  tencent: "https://docs.qq.com/",
  feishu: "https://docs.feishu.cn/",
  wps: "https://www.kdocs.cn/",
};
export const bossShortcut = z
  .string()
  .regex(
    /^(?=Ctrl|Alt|Meta|(?:Shift\+)?F\d)(?:Ctrl\+)?(?:Alt\+)?(?:Meta\+)?(?:Shift\+)?(?:F(?:[1-9]|1[0-2])|[A-Z0-9]|Backquote)$/,
  );
const bossKey = z.object({
  enabled: z.boolean(),
  shortcut: bossShortcut,
  target: z.enum(bossTarget.values),
  custom: z.string(),
  replace: z.boolean(),
});
const defaultBossKey = {
  enabled: false,
  shortcut: "F4",
  target: "microsoft",
  custom: "",
  replace: true,
} as const;
export function bossUrl(value: z.output<typeof bossKey>) {
  const url = URL.parse(
    value.target === "custom" ? value.custom : bossTargets[value.target],
  );
  if (
    url &&
    ["https:", "http:"].includes(url.protocol) &&
    !url.username &&
    !url.password
  )
    return url.href;
}
export const settingSpecs = {
  mctsBot: spec("mcts-bot", z.stringbool().catch(false)),
  mctsProfile: spec(
    "mcts-profile",
    z.preprocess((raw) => {
      if (typeof raw === "string")
        try {
          return JSON.parse(raw);
        } catch {
          return {};
        }
      return {};
    }, searchProfile.catch(searchDefaults)),
  ),
  llmBot: spec("llm-bot", z.stringbool().catch(false)),
  llmProfile: spec("llm-profile", storedProfile),
  llmTimeout: enumSpec("llm-timeout", ["10", "30", "60", "120"], "30"),
  llmProvider: enumSpec(
    "llm-provider",
    ["none", "browser", "local", "remote"],
    "none",
  ),
  ratio: enumSpec(menuSettingKeys.ratio, ratioValues, defaultViewport.ratio),
  landscape: spec(
    menuSettingKeys.landscape,
    z.stringbool().catch(defaultViewport.landscape),
  ),
  autoSelectTarget: spec("auto-select-target", z.stringbool().catch(true)),
  bossKey: spec(
    menuSettingKeys.bossKey,
    z.preprocess((raw) => {
      if (typeof raw === "string")
        try {
          return JSON.parse(raw);
        } catch {
          return undefined;
        }
      return undefined;
    }, bossKey.catch(defaultBossKey)),
  ),
  keyboard: spec(menuSettingKeys.keyboard, z.stringbool().catch(false)),
  gamepad: spec(menuSettingKeys.gamepad, z.stringbool().catch(false)),
  hints: enumSpec(menuSettingKeys.hints, hintValues, "none"),
} as const;

type Specs = typeof settingSpecs;
export type Settings = {
  [K in keyof Specs]: z.output<Specs[K]["schema"]>;
};
export type SettingName = keyof Settings;
export type Ratio = Settings["ratio"];
export type Hints = Settings["hints"];

function parseSetting<S extends z.ZodType>(
  setting: { key: string; schema: S },
  raw: string | null,
): z.output<S> {
  return setting.schema.parse(raw);
}

export function parseSettings(read: (key: string) => string | null): Settings {
  return {
    mctsBot: parseSetting(settingSpecs.mctsBot, read(settingSpecs.mctsBot.key)),
    mctsProfile: parseSetting(
      settingSpecs.mctsProfile,
      read(settingSpecs.mctsProfile.key),
    ),
    llmBot: parseSetting(
      settingSpecs.llmBot,
      read(settingSpecs.llmBot.key) ?? read("advanced-bot"),
    ),
    llmProfile: parseSetting(
      settingSpecs.llmProfile,
      read(settingSpecs.llmProfile.key) ?? read("bot-profile"),
    ),
    llmTimeout: parseSetting(
      settingSpecs.llmTimeout,
      read(settingSpecs.llmTimeout.key) ?? read("bot-timeout"),
    ),
    llmProvider: parseSetting(
      settingSpecs.llmProvider,
      read(settingSpecs.llmProvider.key) ?? read("bot-provider"),
    ),
    ratio: parseSetting(settingSpecs.ratio, read(settingSpecs.ratio.key)),
    landscape: parseSetting(
      settingSpecs.landscape,
      read(settingSpecs.landscape.key),
    ),
    autoSelectTarget: parseSetting(
      settingSpecs.autoSelectTarget,
      read(settingSpecs.autoSelectTarget.key),
    ),
    bossKey: parseSetting(settingSpecs.bossKey, read(settingSpecs.bossKey.key)),
    keyboard: parseSetting(
      settingSpecs.keyboard,
      read(settingSpecs.keyboard.key),
    ),
    gamepad: parseSetting(settingSpecs.gamepad, read(settingSpecs.gamepad.key)),
    hints: parseSetting(settingSpecs.hints, read(settingSpecs.hints.key)),
  };
}
