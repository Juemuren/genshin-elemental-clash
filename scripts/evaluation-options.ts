import { parseArgs } from "node:util";

// 依赖预设或其它参数的默认值在解析关联选项后再应用。
type DefaultValue =
  | string
  | boolean
  | undefined
  | { readonly deferred: string };
type Definitions = Record<string, readonly [DefaultValue, string, string?]>;
type Values<T extends Definitions> = {
  [K in keyof T]: T[K][0] extends boolean
    ? boolean
    : T[K][0] extends string
      ? string
      : string | undefined;
};

export function evaluationOptions<const T extends Definitions>(
  prefix: "LLM" | "MCTS",
  args: string[],
  env: NodeJS.ProcessEnv,
  definitions: T,
  overrides: Partial<Record<keyof T, readonly (keyof T)[]>> = {},
) {
  const entries = Object.entries(definitions);
  const help = ["help", [false, "显示帮助"]] as const;
  const { values }: { values: Record<string, string | boolean | undefined> } =
    parseArgs({
      args,
      allowNegative: true,
      options: {
        ...Object.fromEntries(
          entries.map(([key, [fallback]]) => [
            key,
            {
              type:
                typeof fallback === "boolean"
                  ? ("boolean" as const)
                  : ("string" as const),
            },
          ]),
        ),
        help: { type: "boolean", short: "h" },
      },
    });
  const variable = (key: string) =>
    `${prefix}_${key.replaceAll("-", "_").toUpperCase()}`;
  function read(key: string, fallback: DefaultValue) {
    // 命令行切换来源时，不继承与新来源互斥的环境变量。
    const skip = overrides[key]?.some(
      (other) => values[String(other)] !== undefined,
    );
    const raw =
      values[key] ??
      (skip ? undefined : env[variable(key)]) ??
      (typeof fallback === "object" ? undefined : fallback);
    if (typeof fallback === "boolean") {
      if (typeof raw === "boolean") return raw;
      if (raw === "1" || raw === "true") return true;
      if (raw === "0" || raw === "false") return false;
      throw new Error(`${variable(key)} 只接受 1、0、true 或 false`);
    }
    if (raw === undefined) return;
    const text = String(raw).trim();
    if (!text) throw new Error(`--${key} 不能为空`);
    return text;
  }
  function displayDefault(value: DefaultValue) {
    if (typeof value === "object") return value.deferred;
    if (typeof value === "boolean") return Number(value);
    return value ?? "—";
  }
  if (read("help", false)) {
    console.info(
      `pnpm evaluate:${prefix.toLowerCase()} [选项]\n命令行优先于环境变量，其次使用默认值。`,
    );
    const rows = [...entries, help].map(([key, [fallback, description]]) => {
      const option =
        typeof fallback === "boolean" ? `--[no-]${key}` : `--${key}`;
      const label = key === "help" ? `-h, ${option}` : option;
      return [
        label,
        {
          环境变量: variable(key),
          默认值: displayDefault(fallback),
          说明: description,
        },
      ] as const;
    });
    const table = Object.fromEntries(rows);
    if (process.stdout.columns < 100) {
      console.table(table, ["默认值", "说明"]);
      console.info(
        `环境变量以 ${prefix}_ 开头，选项名转大写，连字符改为下划线。`,
      );
    } else {
      console.table(table);
    }
    for (const [key, [, , note]] of entries) {
      if (note) console.info(`--${key}  ${note}`);
    }
    return;
  }
  return Object.fromEntries(
    entries.map(([key, [fallback]]) => [key, read(key, fallback)]),
  ) as Values<T>;
}

export const opponentOption = [
  "basic",
  "对手策略",
  "basic 房间基础人机，light 不进行推演",
] as const;

export function opponentMode(value: unknown) {
  if (value === "basic" || value === "light") return value;
  throw new Error("--opponent 可选 basic 或 light");
}

export type ProgressMode = "game" | "round" | "decision";
export function progressMode(value: string): ProgressMode {
  if (value === "game" || value === "round" || value === "decision")
    return value;
  throw new Error("--progress 可选 game、round 或 decision");
}
