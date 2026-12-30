import { duelSchedule } from "./duel-schedule.ts";
import type { Runtime } from "./evaluation.ts";
import {
  choice,
  enumeration,
  evaluationOptions,
  flag,
  gamesOption,
  maxDecisionsOption,
  opponentOption,
  optional,
  progressOption,
  seconds,
  seedOption,
  text,
  timeoutOption,
  type Values,
} from "./evaluation-options.ts";

const defaultFormat = "json_schema";
const responseFormats = [defaultFormat, "json_object"] as const;
const defaultStyle = "sport";
const flags = {
  opponent: opponentOption,
  character: text("角色（逗号分隔）", "迪卢克"),
  seed: seedOption(42),
  games: optional(gamesOption, "取最小值"),
  preset: text(
    "服务预设",
    undefined,
    "ollama、deepseek、openai。远程密钥用 LLM_API_KEY",
  ),
  model: optional(
    text("模型名称", undefined, "本地和自定义服务必填"),
    "使用服务预设",
  ),
  base: optional(text("自定义服务地址", undefined), "使用服务预设"),
  "response-format": optional(
    enumeration(
      "响应格式",
      responseFormats,
      defaultFormat,
      `仅自定义服务可选 ${responseFormats.join("、")}`,
    ),
    `使用预设格式，自定义服务使用 ${defaultFormat}`,
  ),
  temperature: optional(text("采样温度（0～2）", undefined), "由服务决定"),
  effort: text("思考强度", "default"),
  "token-limit": optional(text("输出 Token 上限", undefined), "由服务决定"),
  context: text("上下文档位", "auto", "auto、full、focused、core、minimal"),
  style: optional(
    text("对战风格", undefined, "sport、business、offensive、defensive"),
    `未指定自定义风格则使用 ${defaultStyle}`,
  ),
  "custom-style": text("自定义对战风格", undefined),
  "decision-seconds": seconds("决策时限（秒）", 30),
  "timeout-seconds": timeoutOption,
  "max-decisions": maxDecisionsOption,
  progress: progressOption,
  output: text("结果根目录", "test-results/llm"),
  details: flag("保存决策明细"),
};

export function llmOptions(args: string[], env: NodeJS.ProcessEnv = {}) {
  const values = evaluationOptions("LLM", args, env, flags, {
    preset: ["base"],
    base: ["preset"],
    "response-format": ["preset"],
    "custom-style": ["style"],
    style: ["custom-style"],
  });
  if (!values) return;
  return {
    values,
    ...duelSchedule(values),
    output: values.output,
    progress: values.progress,
  };
}

export function modelOptions(
  {
    servicePresets,
    generationParameters,
    workbenchChoices,
    chatEndpoint,
  }: Runtime,
  options: Values<typeof flags>,
) {
  const custom = options["custom-style"];
  if (custom && options.style !== undefined)
    throw new Error("--custom-style 需填写内容，且不能与 --style 同用");
  const battleStyle = choice(
    "style",
    options.style ?? defaultStyle,
    workbenchChoices.battleStyle.values.filter((value) => value !== "custom"),
  );
  const common = {
    context: choice(
      "context",
      options.context,
      workbenchChoices.context.values,
    ),
    battleStyle: custom ? ("custom" as const) : battleStyle,
    customBattleStyle: custom,
    opponent: options.opponent,
    "decision-seconds": options["decision-seconds"],
    "timeout-seconds": options["timeout-seconds"],
    "max-decisions": options["max-decisions"],
  };
  const preset =
    options.preset === undefined
      ? undefined
      : choice(
          "preset",
          options.preset,
          workbenchChoices.servicePreset.values.filter(
            (id) => id !== "customApi",
          ),
        );
  if (
    preset &&
    (options.base !== undefined || options["response-format"] !== undefined)
  )
    throw new Error("--preset 不能与 --base 或 --response-format 同用");
  const selected = preset ? servicePresets[preset] : undefined;
  const base = String(selected?.base ?? options.base ?? "").trim();
  if (!base)
    throw new Error("请指定 --preset 或使用 --base 和 --model 配置服务");
  const local = !!chatEndpoint(base, true);
  if (!local && !chatEndpoint(base, false))
    throw new Error("--base 需使用本机回环地址或远程 HTTPS 基础地址");
  const responseFormat =
    options["response-format"] ??
    (selected?.jsonMode ? "json_object" : defaultFormat);
  const model = String(options.model ?? selected?.model ?? "").trim();
  if (!model) throw new Error("请用 --model 指定模型名称");
  const service = selected ?? servicePresets.customApi;
  const effort = choice("effort", options.effort, service.efforts);
  const parameters = generationParameters(
    service,
    effort,
    options.temperature ?? "",
    options["token-limit"] ?? "",
  );
  if (!parameters)
    throw new Error(
      "--temperature 必须介于 0 和 2 之间，--token-limit 必须为正整数",
    );
  return {
    ...common,
    preset,
    parameters,
    source: local ? ("local" as const) : ("remote" as const),
    base,
    model,
    responseFormat,
  };
}
