import { parseArgs } from "node:util";
import { duelSchedule, integer } from "./duel-schedule.ts";
import type { Runtime } from "./evaluation.ts";

const flags = {
  preset: "ollama、deepseek 或 openai，沿用工作台的地址和 JSON 格式",
  source: "mock（默认）、local 或 remote，远程密钥从 LLM_API_KEY 读取",
  model: "服务模型名称，模拟可选 basic（默认）、invalid 或 mixed",
  base: "Chat Completions 基础地址，本地默认使用 Ollama 预设地址",
  session: "independent（默认）或 continuous（保留最近四次有效问答）",
  context: "auto（默认）、full、focused、core 或 minimal",
  style: "sport（默认）、business 或 defensive",
  opponent: "light（默认）或 basic",
  character: "角色名，逗号分隔，默认迪卢克",
  seed: "起始种子，默认 42",
  games: "总局数，默认每个角色两局，须能按角色交换座位",
  "decision-seconds": "单次决策时限，默认 30 秒",
  "timeout-seconds": "整轮时限，默认 3600 秒",
  "max-decisions": "单局决策上限，默认 20000",
  output: "结果根目录，默认 test-results/llm",
};
export function llmOptions(args: string[]) {
  const {
    values,
  }: {
    values: Partial<
      Record<keyof typeof flags, string> &
        Record<"json-mode" | "details" | "help", boolean>
    >;
  } = parseArgs({
    args,
    options: {
      ...Object.fromEntries(
        Object.keys(flags).map((key) => [key, { type: "string" as const }]),
      ),
      "json-mode": { type: "boolean" },
      details: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.info("pnpm evaluate:llm [选项]");
    for (const [key, desc] of Object.entries(flags))
      console.info(`  --${key.padEnd(18)} ${desc}`);
    console.info("  --details            保存每次决策的耗时和调用结果");
    console.info(
      "  --json-mode          自定义服务使用 json_object，默认 json_schema",
    );
    return;
  }
  const { characters, totalGames, seed, seedCount } = duelSchedule(
    values.character ?? "迪卢克",
    values.games,
    values.seed ?? "42",
  );
  const output = (values.output ?? "test-results/llm").trim();
  if (!output) throw new Error("--output 不能为空");
  return { values, characters, totalGames, seed, seedCount, output };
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
    workbenchChoices,
    chatEndpoint,
  }: Runtime,
  options: Record<string, unknown>,
) {
  const common = {
    session: choice("session", options.session ?? "independent", [
      "independent",
      "continuous",
    ]),
    context: choice(
      "context",
      options.context ?? "auto",
      workbenchChoices.context.values,
    ),
    style: choice(
      "style",
      options.style ?? "sport",
      workbenchChoices.style.values.filter((id) => id !== "custom"),
    ),
    opponent: choice("opponent", options.opponent ?? "light", [
      "light",
      "basic",
    ]),
    "decision-seconds": integer(
      "decision-seconds",
      String(options["decision-seconds"] ?? 30),
      1,
      2147483,
    ),
    "timeout-seconds": integer(
      "timeout-seconds",
      String(options["timeout-seconds"] ?? 3600),
      1,
      2147483,
    ),
    "max-decisions": integer(
      "max-decisions",
      String(options["max-decisions"] ?? 20000),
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
    choice("source", options.source ?? "mock", ["mock", "local", "remote"]);
  if (source === "mock") {
    if (options.base !== undefined || options["json-mode"])
      throw new Error("模拟模型不使用服务地址或 JSON 模式");
    return {
      ...common,
      source,
      model: choice("model", options.model ?? "basic", [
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
  return {
    ...common,
    preset,
    source,
    base,
    model,
    "json-mode": selected?.jsonMode ?? !!options["json-mode"],
  };
}
