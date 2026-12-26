import type { Actor, Input, Instruction, Predicate, Program } from "../ir";

// 编写层保留符号身份。只有编译时才将引用解析为作用域内的槽位名。
export type Scope = ReadonlyMap<symbol, string>;
export type Build<T> = (scope: Scope) => T;
export type Step = Build<Instruction>;
export type Fields = Record<
  string,
  { input: Input; bind: (key: symbol) => unknown }
>;
export type Bound<D extends Fields> = {
  [K in keyof D]: ReturnType<D[K]["bind"]>;
};
export interface SkillSource<D extends Fields> {
  metadata: Omit<Program, "发动" | "条件" | "效果">;
  fields: D | Record<string, never>;
  condition?: Build<Predicate>;
  current: symbol;
  effect: (bindings: Bound<D>) => Step;
}
export interface Request {
  kind: "request" | "alternate";
  first: Build<Actor>;
  second: Build<Actor>;
  requirement: { 名称: string } | { 子类型: "攻击牌" };
  stopped: symbol;
  other: symbol;
  body: Step;
}

// 保留旧版校验入口，运行时直接引用 IR。
export * from "../ir";
