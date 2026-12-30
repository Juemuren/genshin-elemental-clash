import { parseArgs } from "node:util";

type Option = {
  description: string;
  note?: string;
  fallback: string | number | boolean | undefined;
  parse: (key: string, raw: string) => string | number | boolean;
};
type Definitions = Record<string, Option>;
export type Values<T extends Definitions> = {
  [K in keyof T]:
    | ReturnType<T[K]["parse"]>
    | Extract<T[K]["fallback"], undefined>;
};

export function text<T extends string | undefined>(
  description: string,
  fallback: T,
  note = "",
) {
  return {
    description,
    fallback,
    note,
    parse: (_key: string, raw: string) => raw,
  };
}

export function optional<
  T extends Option & { fallback: string | number | undefined },
>({ fallback: _, ...option }: T, rule: string) {
  return {
    ...option,
    fallback: undefined,
    note: [option.note, `省略时${rule}`].filter(Boolean).join("，"),
  };
}

export function flag(description: string) {
  return {
    description,
    fallback: false,
    parse(variable: string, raw: string) {
      if (raw === "1" || raw === "true") return true;
      if (raw === "0" || raw === "false") return false;
      throw new Error(`${variable} 只接受 1、0、true 或 false`);
    },
  };
}

export function integer(
  description: string,
  fallback: number,
  { min = 1, max = Number.MAX_SAFE_INTEGER, note = "" } = {},
) {
  const range =
    max === Number.MAX_SAFE_INTEGER && min === 1
      ? "正整数"
      : `${min} 到 ${max} 之间的整数`;
  return {
    description,
    fallback,
    note: [range, note].filter(Boolean).join("，"),
    parse(key: string, raw: string) {
      const n = Number(raw);
      if (!/^\d+$/.test(raw) || n < min || n > max)
        throw new Error(`--${key} 必须是${range}`);
      return n;
    },
  };
}

export function numeric(
  description: string,
  fallback: number,
  { min, max }: { min: number; max: number },
) {
  return {
    description,
    fallback,
    note: `${min} ~ ${max}`,
    parse(key: string, raw: string) {
      const n = Number(raw);
      if (!(n >= min && n <= max))
        throw new Error(`--${key} 必须介于 ${min} 和 ${max} 之间`);
      return n;
    },
  };
}

export function choice<const T extends string>(
  key: string,
  raw: unknown,
  values: readonly T[],
) {
  const selected = values.find((value) => value === raw);
  if (selected === undefined)
    throw new Error(`--${key} 可选 ${values.join("、")}`);
  return selected;
}

export function enumeration<const T extends string>(
  description: string,
  values: readonly T[],
  fallback: NoInfer<T>,
  note = values.join("、"),
) {
  return {
    description,
    fallback,
    note,
    parse: (key: string, raw: string) => choice(key, raw, values),
  };
}

const opponents = [
  ["basic", "基础人机"],
  ["light", "轻量人机"],
] as const;
export const opponentOption = enumeration(
  "对手策略",
  opponents.map(([key]) => key),
  "basic",
  opponents.map((entry) => entry.join(" ")).join("，"),
);
export const progressOption = enumeration(
  "进度频率",
  ["game", "round", "decision"],
  "game",
);
export type ProgressMode = ReturnType<typeof progressOption.parse>;
export const seconds = (description: string, fallback: number) =>
  integer(description, fallback, { max: Math.floor(0x7fffffff / 1000) });
export const timeoutOption = seconds("整轮时限（秒）", 3600);
export const maxDecisionsOption = integer("单局决策上限", 20000);
export const seedOption = (seed: number) =>
  integer("起始种子", seed, { min: 0, max: 0xffffffff });
export const gamesOption = integer("总局数", 100, {
  note: "须为角色数 * 2 的整数倍",
});

export function evaluationOptions<const T extends Definitions>(
  prefix: "LLM" | "MCTS",
  args: string[],
  env: NodeJS.ProcessEnv,
  definitions: T,
  overrides: Partial<Record<keyof T, readonly (keyof T)[]>> = {},
) {
  const entries = Object.entries(definitions);
  const help: [string, Option] = ["help", flag("显示帮助")];
  const { values }: { values: Record<string, string | boolean | undefined> } =
    parseArgs({
      args,
      allowNegative: true,
      options: {
        ...Object.fromEntries(
          entries.map(([key, { fallback }]) => [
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
  function read(key: string, { fallback, parse }: Option) {
    // 命令行切换来源时，不继承与新来源互斥的环境变量。
    const skip = overrides[key]?.some(
      (other) => values[String(other)] !== undefined,
    );
    const raw = values[key] ?? (skip ? undefined : env[variable(key)]);
    if (raw === undefined) return fallback;
    if (typeof raw === "boolean") return raw;
    if (typeof fallback === "boolean") return parse(variable(key), raw);
    const value = raw.trim();
    if (!value) throw new Error(`--${key} 不能为空`);
    return parse(key, value);
  }
  if (read("help", help[1])) {
    console.info(
      `pnpm evaluate:${prefix.toLowerCase()} [选项]\n命令行优先于环境变量，环境变量优先于默认值。`,
    );
    const rows = [...entries, help].map(([key, { fallback, description }]) => {
      const option =
        typeof fallback === "boolean" ? `--[no-]${key}` : `--${key}`;
      const label = key === "help" ? `-h, ${option}` : option;
      return [
        label,
        {
          环境变量: variable(key),
          默认值: fallback ?? "—",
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
    for (const [key, { note }] of entries) {
      if (note) console.info(`--${key}  ${note}`);
    }
    return;
  }
  return Object.fromEntries(
    entries.map(([key, option]) => [key, read(key, option)]),
  ) as Values<T>;
}
