import type { Instruction } from "../language/ast";
export type Local =
  | { kind: "cards"; name: string; value: readonly string[] }
  | { kind: "number"; name: string; value: number }
  | { kind: "character"; name: string; value: string }
  | { kind: "card"; name: string; value: string };

export interface Facts {
  readonly ap: number;
  readonly available: number;
}
export interface Execution {
  readonly kind: "resolving";
  readonly program: string;
  readonly self: string;
  readonly source?: string;
  readonly locals: readonly Local[];
  readonly remaining: readonly Instruction[];
}

export type Destination = (
  | { kind: "hand"; owner: string }
  | { kind: "top" | "bottom" }
) & { count: number };

export interface Allocation {
  readonly kind: "allocation";
  readonly next: Execution;
  readonly lanes: readonly Destination[];
  readonly preview: readonly number[];
}
export interface Order {
  readonly kind: "order";
  readonly ids: readonly number[];
}
