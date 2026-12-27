import { isLegal } from "@gec/engine/core";
import { type Action, actionSchema, type Offer } from "@gec/engine/types";
import type { DecisionRequest } from "../types";

type Candidate = Pick<Offer, "action" | "selection">;

function fields(action: Action) {
  return Object.entries(action).filter(([, value]) => value !== undefined);
}

function branch(
  { action, selection }: Candidate,
  varying?: { key: string; values: unknown[] },
) {
  const properties = Object.fromEntries(
    fields(action).map(([key, value]): [string, object] => {
      if (key === "cards" && selection?.count) {
        return [
          key,
          {
            type: "array",
            minItems: selection.count,
            maxItems: selection.count,
            uniqueItems: true,
            items: { type: "integer", enum: selection.cards },
          },
        ];
      }
      if (varying?.key === key) return [key, { enum: varying.values }];
      return [key, { const: value }];
    }),
  );
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

// 只有一个字段变化时才可合并，避免生成候选中不存在的牌与目标组合。
function branches(group: Candidate[]) {
  const first = group[0];
  if (!first) throw new Error("缺少候选操作");
  const rows = group.map(({ action }) => new Map(fields(action)));
  const changed = fields(first.action).filter(([key, value]) =>
    rows.some((row) => JSON.stringify(row.get(key)) !== JSON.stringify(value)),
  );
  const [field] = changed;
  if (!field) return [branch(first)];
  if (changed.length > 1) return group.map((offer) => branch(offer));
  const [key] = field;
  const values = new Map(
    rows.map((row) => [JSON.stringify(row.get(key)), row.get(key)]),
  );
  return [branch(first, { key, values: [...values.values()] })];
}

export function actionConstraint(offers: readonly Candidate[]) {
  const groups = new Map<string, Candidate[]>();
  for (const offer of offers) {
    const keys = fields(offer.action)
      .map(([key]) => key)
      .sort();
    const signature = JSON.stringify([
      offer.action.kind,
      keys,
      offer.selection,
    ]);
    const group = groups.get(signature);
    if (group) group.push(offer);
    else groups.set(signature, [offer]);
  }
  const alternatives = Array.from(groups.values()).flatMap(branches);
  const [first] = alternatives;
  if (!first) throw new Error("缺少候选操作");
  return alternatives.length === 1 ? first : { anyOf: alternatives };
}

export function parseModelAction(text: string) {
  try {
    const input: unknown = JSON.parse(text);
    const result = actionSchema.safeParse(input);
    // Zod 默认移除额外字段。模型必须严格返回一个操作。
    if (
      result.success &&
      input &&
      typeof input === "object" &&
      Object.keys(input).length === Object.keys(result.data).length
    )
      return result.data;
  } catch {
    return undefined;
  }
}

export function languageDecision({ state, prompt, offers }: DecisionRequest) {
  const candidates = offers.filter(
    ({ action }) =>
      action.kind !== "surrender" &&
      !(action.kind === "mode" && action.option === "offerTruce"),
  );
  const [first] = candidates;
  if (!first) throw new Error("缺少可执行的候选操作");
  if (candidates.length === 1 && !first.selection)
    return { kind: "forced" as const, action: first.action };
  return {
    kind: "choice" as const,
    prompt: [
      "你控制 state.seat。根据 state.objective 和当前决策 prompt，从 offers 中选择一个合法操作。",
      "只返回所选候选的 action 对象。若有 selection，从 selection.cards 选出 count 个不同编号填入 action.cards，按 distribution.lanes 顺序排列，分组时只在组内排序。",
      JSON.stringify({ state, prompt, offers: candidates }, (key, value) =>
        key === "instanceId" ? undefined : value,
      ),
    ].join("\n"),
    schema: actionConstraint(candidates),
    resolve(text: string) {
      const action = parseModelAction(text);
      return action && isLegal(candidates, action) ? action : undefined;
    },
  };
}
