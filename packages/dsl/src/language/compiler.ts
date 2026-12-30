import { type Program, programSchema } from "../ir";
import type { Bound, Fields, Request, Scope, SkillSource, Step } from "./ast";

export function reference(key: symbol, scope: Scope) {
  const name = scope.get(key);
  if (!name) throw new Error("引用超出本技能的绑定作用域");
  return { kind: "variable", name } as const;
}

export function compileProgram<D extends Fields>({
  metadata,
  fields,
  condition,
  current,
  effect,
}: SkillSource<D>): Program {
  const scope = new Map<symbol, string>();
  const inputs: Program["发动"] = [];
  const bindings = Object.fromEntries(
    Object.entries(fields).map(([name, field]) => {
      const key = Symbol(name);
      scope.set(key, name);
      inputs.push({ name, input: field.input });
      return [name, field.bind(key)];
    }),
  ) as Bound<D>;

  return programSchema.parse({
    ...metadata,
    发动: inputs,
    ...(condition ? { 条件: condition(new Map([[current, "current"]])) } : {}),
    效果: effect(bindings)(scope),
  });
}

export function compileRequest(request: Request): Step {
  return (scope) => {
    const stopped = `停止者${scope.size}`,
      other = `另一方${scope.size}`;
    const child = new Map(scope)
      .set(request.stopped, stopped)
      .set(request.other, other);
    return {
      kind: "alternate",
      first: request.first(scope),
      second: request.second(scope),
      requirement: request.requirement,
      success:
        request.kind === "request"
          ? { kind: "continue" }
          : { kind: "repeat", args: ["second", "first"] },
      stop: { stopped, other, body: request.body(child) },
    };
  };
}
