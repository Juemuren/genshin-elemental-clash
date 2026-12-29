import { duelSchedule, integer } from "./duel-schedule.ts";
import type { Runtime } from "./evaluation.ts";
import { evaluationOptions, progressMode } from "./evaluation-options.ts";

const flags = {
  preset: [undefined, "ollama、deepseek 或 openai，沿用工作台服务预设"],
  source: [{ deferred: "mock" }, "mock、local、remote（密钥用 LLM_API_KEY）"],
  model: [{ deferred: "basic" }, "服务模型名或模拟策略 basic、invalid、mixed"],
  base: [{ deferred: "随服务预设" }, "自定义 Chat Completions 基础地址"],
  "json-mode": [false, "自定义服务使用 json_object"],
  temperature: [{ deferred: "由服务决定" }, "采样温度（0 到 2）"],
  effort: [{ deferred: "default" }, "思考强度，使用预设支持的档位"],
  "token-limit": [{ deferred: "由服务决定" }, "输出 Token 上限，正整数"],
  session: ["independent", "independent 或 continuous（保留最近四次有效问答）"],
  context: ["auto", "auto、full、focused、core 或 minimal"],
  style: [{ deferred: "sport" }, "sport、business、defensive 或 custom"],
  "custom-style": [undefined, "自定义对手风格提示词"],
  opponent: ["light", "light 或 basic"],
  progress: ["game", "game、round 或 decision"],
  character: ["迪卢克", "角色列表，逗号分隔"],
  seed: ["42", "起始种子"],
  games: [{ deferred: "角色数 × 2" }, "总局数，须能被角色数 × 2 整除"],
  "decision-seconds": ["30", "单次决策时限（秒）"],
  "timeout-seconds": ["3600", "整轮时限（秒）"],
  "max-decisions": ["20000", "单局决策上限"],
  output: ["test-results/llm", "结果根目录"],
  details: [false, "保存每次决策的耗时和调用结果"],
} as const;

export function llmOptions(args: string[], env: NodeJS.ProcessEnv = {}) {
  const values = evaluationOptions("LLM", args, env, flags, {
    preset: ["source"],
    source: ["preset"],
    base: ["preset"],
    "json-mode": ["preset"],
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
    defaultLocalPreset,
    generationParameters,
    workbenchChoices,
    chatEndpoint,
  }: Runtime,
  options: Record<string, unknown>,
) {
  const custom = String(options["custom-style"] ?? "").trim();
  const style = choice(
    "style",
    options.style ?? (custom ? "custom" : flags.style[0].deferred),
    workbenchChoices.style.values,
  );
  if (style === "custom" && !custom)
    throw new Error("自定义风格需指定 --custom-style");
  const common = {
    session: choice("session", options.session ?? flags.session[0], [
      "independent",
      "continuous",
    ]),
    context: choice(
      "context",
      options.context ?? flags.context[0],
      workbenchChoices.context.values,
    ),
    style,
    customStyle: style === "custom" ? custom : undefined,
    opponent: choice("opponent", options.opponent ?? flags.opponent[0], [
      "light",
      "basic",
    ]),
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
    (options.base !== undefined ||
      options.source !== undefined ||
      options["json-mode"])
  ) {
    throw new Error(
      "--preset 已指定来源、地址和 JSON 格式，不能与 --source、--base 或 --json-mode 同用",
    );
  }
  const selected = preset ? servicePresets[preset] : undefined;
  const source =
    selected?.source ??
    choice("source", options.source ?? flags.source[0].deferred, [
      "mock",
      "local",
      "remote",
    ]);
  if (source === "mock") {
    if (
      options.temperature !== undefined ||
      options.effort !== undefined ||
      options["token-limit"] !== undefined
    )
      throw new Error(
        "模拟模型不支持 --temperature、--effort 或 --token-limit",
      );
    if (options.base !== undefined || options["json-mode"])
      throw new Error("模拟模型不使用服务地址或 JSON 模式");
    return {
      ...common,
      source,
      model: choice("model", options.model ?? flags.model[0].deferred, [
        "basic",
        "invalid",
        "mixed",
      ]),
    };
  }
  const local = source === "local";
  const base = String(
    selected?.base ??
      options.base ??
      (local ? servicePresets[defaultLocalPreset].base : ""),
  ).trim();
  if (!chatEndpoint(base, local))
    throw new Error("请用 --base 指定本机回环地址或远程 HTTPS 基础地址");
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
    source,
    base,
    model,
    "json-mode": selected?.jsonMode ?? !!options["json-mode"],
  };
}
