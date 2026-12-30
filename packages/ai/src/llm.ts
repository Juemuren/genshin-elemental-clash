import type { DecisionRequest } from "@gec/controllers";
import { isLegal } from "@gec/engine/core";
import { type Action, actionSchema, type Offer } from "@gec/engine/types";
import * as z from "zod";
import { decisionContext } from "./decision";

type Candidate = Pick<Offer, "action" | "selection">;

// 只有带 cards 的操作可以用选牌条件替换占位数组。新增操作必须声明其可变输入。
const selectionField = {
  draw: null,
  play: null,
  skill: "cards",
  answer: "cards",
  discard: "cards",
  end: null,
  surrender: null,
  point: null,
  mode: null,
} satisfies {
  [K in Action["kind"]]: Extract<Action, { kind: K }> extends {
    cards: number[];
  }
    ? "cards"
    : null;
};

type Value = number | string | number[];
function fields(action: Record<string, Value | undefined>) {
  return Object.entries(action).filter(
    (entry): entry is [string, Value] => entry[1] !== undefined,
  );
}

function literals(values: Value[]) {
  if (
    values.every(
      (value) => typeof value === "number" || typeof value === "string",
    )
  )
    return z.literal(values);
  if (!values.every(Array.isArray)) throw new Error("同一候选字段的类型不一致");
  // 数组必须按内容和顺序比较，不能用引用相等的字面量校验。
  return z
    .array(z.number())
    .refine((ids) =>
      values.some(
        (value) =>
          value.length === ids.length && value.every((id, i) => id === ids[i]),
      ),
    )
    .meta(values.length === 1 ? { const: values[0] } : { enum: values });
}

function branch(
  { action, selection }: Candidate,
  varying?: { key: string; values: Value[] },
) {
  const selected = selectionField[action.kind];
  if (selection && !selected) throw new Error("当前操作不支持选牌");
  const shape: Record<string, z.ZodType> = {};
  for (const [key, value] of fields(action)) {
    if (key === selected && selection?.count) {
      const id = z.literal(selection.cards).meta({ type: "integer" });
      shape[key] = z.array(id).length(selection.count);
    } else {
      shape[key] = literals(varying?.key === key ? varying.values : [value]);
    }
  }
  return z.strictObject(shape);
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
  const values = new Map<string, Value>();
  for (const row of rows) {
    const value = row.get(key);
    if (value === undefined) throw new Error(`候选缺少字段 ${key}`);
    values.set(JSON.stringify(value), value);
  }
  return [branch(first, { key, values: [...values.values()] })];
}

function candidateSchema(offers: readonly Candidate[], chat = false) {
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
  const actions = Array.from(groups.values()).flatMap(branches);
  const alternatives = chat
    ? actions.map((action) =>
        action.extend({ chat: z.string().max(300).optional() }),
      )
    : actions;
  const [first] = alternatives;
  if (!first) throw new Error("缺少候选操作");
  return alternatives.length === 1 ? first : z.union(alternatives);
}

function constraint(schema: ReturnType<typeof candidateSchema>) {
  // 保留模型接口使用的精简约束，固定值和枚举已限定类型。
  const { $schema, ...result } = schema.toJSONSchema({
    target: "draft-7",
    override({ jsonSchema }) {
      if ("const" in jsonSchema || "enum" in jsonSchema) {
        if (jsonSchema.type !== "integer") delete jsonSchema.type;
        delete jsonSchema.items;
      }
    },
  });
  return result;
}

export function actionConstraint(offers: readonly Candidate[]) {
  return constraint(candidateSchema(offers));
}

// 复用引擎的每一个操作定义，但拒绝模型添加的字段，不让 Zod 静默剥离。
const modelAction = z.union(
  actionSchema.options.map((option) => option.strict()),
) satisfies z.ZodType<Action>;

function read<S extends z.ZodType>(
  text: string,
  schema: S,
): z.output<S> | undefined {
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    return undefined;
  }
  return z.safeParse(schema, input).data;
}

export function parseModelAction(text: string) {
  return read(text, modelAction);
}

export function languageDecision(input: DecisionRequest, chat = false) {
  const {
    request: { state, prompt },
    candidates,
  } = decisionContext(input);
  const [first] = candidates;
  if (!first) throw new Error("缺少可执行的候选操作");
  if (candidates.length === 1 && !first.selection)
    return { kind: "forced" as const, action: first.action };
  const schema = candidateSchema(candidates, chat);
  const reply = modelAction
    .refine((action) => schema.safeParse(action).success)
    // 牌不可重复、分组不可跨栏等关联约束仍以引擎为准。
    .refine((action) => isLegal(candidates, action))
    .brand<"LegalModelAction">();
  return {
    kind: "choice" as const,
    data: { state, prompt, offers: candidates },
    schema: constraint(schema),
    resolve(
      text: string,
      onChat?: (text: string) => void,
    ): (Action & z.$brand<"LegalModelAction">) | undefined {
      if (!chat) return read(text, reply);
      const parsed = read(
        text,
        z.looseObject({ chat: z.string().max(300).optional() }),
      );
      if (!parsed) return undefined;
      const { chat: message, ...fields } = parsed;
      const action = reply.safeParse(fields).data;
      if (action && message?.trim()) onChat?.(message.trim());
      return action;
    },
  };
}
