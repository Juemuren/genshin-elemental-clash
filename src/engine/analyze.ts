import type { Program } from "../../data/language/ast";
import type { Rulebook } from "./rules";

export interface AnalysisDiagnostic {
  readonly severity: "error" | "warning";
  readonly code: string;
  readonly message: string;
  readonly path: string;
  readonly skill?: string;
}
export interface ProgramSummary {
  instructions: number;
  decisions: number;
  branches: number;
  kinds: Readonly<Record<string, number>>;
}
export interface ProgramAnalysis {
  diagnostics: readonly AnalysisDiagnostic[];
  summary: ProgramSummary;
}
export interface RulebookAnalysis extends ProgramAnalysis {
  programs: number;
}

type AnalysisRules = Pick<
  Rulebook,
  "rescueStatus" | "statuses" | "points" | "cards"
>;
const instructionKinds = new Set<string>([
  "trackDamage",
  "endPhase",
  "freeCards",
  "extraRanges",
  "restrictOthers",
  "blockResponses",
  "reduceHPLimit",
  "reduceAPLimit",
  "loseHp",
  "healTo",
  "consume",
  "ifSelf",
  "each",
  "swapEquipment",
  "repeat",
  "judge",
  "pickTarget",
  "discard",
  "toDiscard",
  "reveal",
  "splitDeck",
  "defeat",
  "ifSameRank",
  "splitColor",
  "revealTop",
  "eachCard",
  "filterSuit",
  "extraDiscard",
  "relay",
  "nearby",
  "alternate",
  "duel",
  "select",
  "gainPoints",
  "boostAttack",
  "infuseAttack",
  "replaceJudgment",
  "cancel",
  "restrict",
  "turnDistance",
  "skipPhases",
  "status",
  "attach",
  "clearStatuses",
  "clearAura",
  "damage",
  "reduceDamage",
  "draw",
  "heal",
  "restoreAP",
  "shield",
  "loseAP",
  "choose",
  "gain",
  "move",
  "distribute",
  "skip",
  "sequence",
  "increaseDamage",
  "ifSource",
  "if",
]);
const decisionKinds = new Set([
  "choose",
  "distribute",
  "duel",
  "alternate",
  "select",
  "pickTarget",
  "relay",
  "extraDiscard",
  "splitDeck",
  "splitColor",
  "ifSameRank",
]);
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

interface WalkContext {
  rules?: AnalysisRules;
  skill?: string;
  problems: AnalysisDiagnostic[];
  used: Set<string>;
  kinds: Record<string, number>;
  instructions: number;
  decisions: number;
  branches: number;
}
function createContext(
  rules: AnalysisRules | undefined,
  skill: string | undefined,
): WalkContext {
  return {
    rules,
    skill,
    problems: [],
    used: new Set(),
    kinds: {},
    instructions: 0,
    decisions: 0,
    branches: 0,
  };
}
function report(
  context: WalkContext,
  severity: "error" | "warning",
  code: string,
  message: string,
  path: string,
) {
  context.problems.push({
    severity,
    code,
    message,
    path,
    skill: context.skill,
  });
}
function collect(value: unknown, path: string, context: WalkContext): void {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries())
      collect(item, `${path}[${index}]`, context);
    return;
  }
  if (!isRecord(value)) return;
  if (typeof value.kind === "string") {
    const kind = value.kind;
    if (instructionKinds.has(kind)) {
      context.instructions++;
      context.kinds[kind] = (context.kinds[kind] ?? 0) + 1;
      if (decisionKinds.has(kind)) context.decisions++;
      if (kind === "if" || kind === "choose" || kind === "ifSelf")
        context.branches++;
    }
    if (kind === "variable" && typeof value.name === "string")
      context.used.add(value.name);
    if (kind === "status" && typeof value.status === "string") {
      const status = value.status;
      if (
        context.rules &&
        status !== context.rules.rescueStatus &&
        !Object.hasOwn(context.rules.statuses, status)
      )
        report(
          context,
          "error",
          "unknown-status",
          `引用了未知状态：${status}`,
          path,
        );
    }
    if (kind === "gainPoints" && typeof value.point === "string") {
      const point = value.point;
      if (context.rules && !Object.hasOwn(context.rules.points, point))
        report(
          context,
          "error",
          "unknown-point",
          `引用了未知积分：${point}`,
          path,
        );
    }
    if (kind === "alternate" && isRecord(value.requirement)) {
      const card = value.requirement.名称;
      if (
        typeof card === "string" &&
        context.rules &&
        !Object.hasOwn(context.rules.cards, card)
      )
        report(
          context,
          "error",
          "unknown-card",
          `引用了未知手牌：${card}`,
          path,
        );
    }
    if (kind === "choose" && Array.isArray(value.options)) {
      const labels = value.options
        .map((option) => (isRecord(option) ? option.label : undefined))
        .filter((label): label is string => typeof label === "string");
      if (new Set(labels).size !== labels.length)
        report(
          context,
          "warning",
          "duplicate-option",
          "分支选项名称重复",
          path,
        );
      if (value.options.length < 2)
        report(context, "warning", "single-option", "选择只有一个分支", path);
    }
    if (kind === "repeat" && isRecord(value.count) && value.count.value === 0)
      report(context, "warning", "repeat-zero", "重复零次", path);
    if (kind === "distribute" && isRecord(value.count)) {
      const lanes = Array.isArray(value.lanes) ? value.lanes : [];
      const amounts = lanes.map((lane) =>
        isRecord(lane) &&
        isRecord(lane.count) &&
        lane.count.kind === "literal" &&
        typeof lane.count.value === "number"
          ? lane.count.value
          : undefined,
      );
      if (
        value.count.kind === "literal" &&
        typeof value.count.value === "number" &&
        amounts.every((amount) => amount !== undefined) &&
        amounts.reduce((sum, amount) => sum + amount, 0) !== value.count.value
      )
        report(
          context,
          "error",
          "distribute-mismatch",
          "分配总数与各去向数量不一致",
          path,
        );
    }
    if (
      kind === "sequence" &&
      Array.isArray(value.steps) &&
      !value.steps.length
    )
      report(context, "warning", "empty-sequence", "顺序指令没有步骤", path);
  }
  for (const [key, child] of Object.entries(value)) {
    if (key === "名称" || key === "描述") continue;
    collect(child, `${path}.${key}`, context);
  }
}
function summaryOf(context: WalkContext): ProgramSummary {
  return {
    instructions: context.instructions,
    decisions: context.decisions,
    branches: context.branches,
    kinds: context.kinds,
  };
}
export function analyzeProgram(
  program: Program,
  rules?: AnalysisRules,
): ProgramAnalysis {
  const context = createContext(rules, program.名称);
  collect(program.效果, "效果", context);
  for (const [index, response] of (program.响应 ?? []).entries())
    collect(response.效果, `响应[${index}].效果`, context);
  for (const { name, input } of program.发动) {
    if (input.kind === "spend" || input.kind === "cards")
      collect(input.maximum, `发动.${name}.maximum`, context);
    if (
      input.kind !== "pay" &&
      input.kind !== "alternative" &&
      !context.used.has(name)
    )
      report(
        context,
        "warning",
        "unused-input",
        `发动输入 ${name} 未在效果中使用`,
        `发动.${name}`,
      );
  }
  return { diagnostics: context.problems, summary: summaryOf(context) };
}

export function analyzeRulebook(rules: Rulebook): RulebookAnalysis {
  const diagnostics: AnalysisDiagnostic[] = [];
  const kinds: Record<string, number> = {};
  let instructions = 0;
  let decisions = 0;
  let branches = 0;
  let programs = 0;
  function merge(analysis: ProgramAnalysis) {
    programs++;
    instructions += analysis.summary.instructions;
    decisions += analysis.summary.decisions;
    branches += analysis.summary.branches;
    for (const [kind, count] of Object.entries(analysis.summary.kinds))
      kinds[kind] = (kinds[kind] ?? 0) + count;
    diagnostics.push(...analysis.diagnostics);
  }
  for (const [name, skill] of Object.entries(rules.skills)) {
    if (skill.program) {
      merge(analyzeProgram(skill.program, rules));
      continue;
    }
    if (!skill.template?.响应?.length) continue;
    const context = createContext(rules, name);
    for (const [index, response] of skill.template.响应.entries())
      collect(response.效果, `${name}.响应[${index}].效果`, context);
    programs++;
    instructions += context.instructions;
    decisions += context.decisions;
    branches += context.branches;
    for (const [kind, count] of Object.entries(context.kinds))
      kinds[kind] = (kinds[kind] ?? 0) + count;
    diagnostics.push(...context.problems);
  }
  return {
    programs,
    diagnostics,
    summary: { instructions, decisions, branches, kinds },
  };
}
