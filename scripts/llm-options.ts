import { duelSchedule, integer } from "./duel-schedule.ts";
import type { Runtime } from "./evaluation.ts";
import {
  evaluationOptions,
  opponentMode,
  opponentOption,
  progressMode,
} from "./evaluation-options.ts";

const flags = {
  opponent: opponentOption,
  character: ["迪卢克", "角色（逗号分隔）"],
  seed: ["42", "起始种子"],
  games: [{ deferred: "角色数 × 2" }, "总局数", "须为角色数 × 2 的整数倍"],

  preset: [
    undefined,
    "服务预设",
    "ollama、deepseek、openai。远程密钥用 LLM_API_KEY",
  ],
  model: [{ deferred: "随服务预设" }, "模型名称", "本地和自定义服务必填"],
  base: [{ deferred: "随服务预设" }, "自定义服务地址"],
  "response-format": [
    { deferred: "随预设或 json_schema" },
    "响应格式",
    "仅自定义服务可选 json_schema、json_object",
  ],

  temperature: [{ deferred: "由服务决定" }, "采样温度（0～2）"],
  effort: [{ deferred: "default" }, "思考强度"],
  "token-limit": [{ deferred: "由服务决定" }, "输出 Token 上限"],
  context: ["auto", "上下文档位", "auto、full、focused、core、minimal"],
  style: [
    { deferred: "sport" },
    "对战风格",
    "sport、business、offensive、defensive",
  ],
  "custom-style": [undefined, "自定义对战风格提示词"],

  "decision-seconds": ["30", "决策时限（秒）"],
  "timeout-seconds": ["3600", "整轮时限（秒）"],
  "max-decisions": ["20000", "单局决策上限"],

  progress: ["game", "进度频率", "game、round、decision"],
  output: ["test-results/llm", "结果根目录"],
  details: [false, "保存决策明细"],
} as const;

export function llmOptions(args: string[], env: NodeJS.ProcessEnv = {}) {
  const values = evaluationOptions("LLM", args, env, flags, {
    preset: ["base"],
    base: ["preset"],
    "response-format": ["preset"],
    "custom-style": ["style"],
    style: ["custom-style"],
  });
  if (!values) return;
  const schedule = duelSchedule(values.character, values.games, values.seed);
  return {
    values,
    ...schedule,
    output: values.output,
    progress: progressMode(values.progress),
  };
}

function choice<const T extends string>(
  key: string,
  raw: unknown,
  values: readonly T[],
) {
  const selected = values.find((value) => value === raw);
  if (selected === undefined)
    throw new Error(`--${key} 可选 ${values.join("、")}`);
  return selected;
}

export function modelOptions(
  {
    servicePresets,
    generationParameters,
    workbenchChoices,
    chatEndpoint,
  }: Runtime,
  options: Record<string, unknown>,
) {
  const custom = String(options["custom-style"] ?? "").trim();
  if (
    options["custom-style"] !== undefined &&
    (!custom || options.style !== undefined)
  )
    throw new Error("--custom-style 需填写内容，且不能与 --style 同用");
  const battleStyle = choice(
    "style",
    options.style ?? flags.style[0].deferred,
    workbenchChoices.battleStyle.values.filter((value) => value !== "custom"),
  );
  const common = {
    context: choice(
      "context",
      options.context ?? flags.context[0],
      workbenchChoices.context.values,
    ),
    battleStyle: custom ? ("custom" as const) : battleStyle,
    customBattleStyle: custom || undefined,
    opponent: opponentMode(options.opponent ?? flags.opponent[0]),
    "decision-seconds": integer(
      "decision-seconds",
      String(options["decision-seconds"] ?? flags["decision-seconds"][0]),
      1,
      2147483,
    ),
    "timeout-seconds": integer(
      "timeout-seconds",
      String(options["timeout-seconds"] ?? flags["timeout-seconds"][0]),
      1,
      2147483,
    ),
    "max-decisions": integer(
      "max-decisions",
      String(options["max-decisions"] ?? flags["max-decisions"][0]),
    ),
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
  const responseFormat = choice(
    "response-format",
    options["response-format"] ??
      (selected?.jsonMode ? "json_object" : "json_schema"),
    ["json_object", "json_schema"],
  );
  const model = String(options.model ?? selected?.model ?? "").trim();
  if (!model) throw new Error("请用 --model 指定模型名称");
  const service = selected ?? servicePresets.customApi;
  const effort = choice(
    "effort",
    options.effort ?? flags.effort[0].deferred,
    service.efforts,
  );
  const parameters = generationParameters(
    service,
    effort,
    String(options.temperature ?? ""),
    String(options["token-limit"] ?? ""),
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
