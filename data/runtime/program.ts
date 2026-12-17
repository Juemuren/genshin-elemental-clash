import type { Instruction } from "../language/ast";
export type Local =
  | { kind: "cards"; name: string; value: readonly string[] }
  | { kind: "number"; name: string; value: number }
  | { kind: "character"; name: string; value: string }
  | { kind: "card"; name: string; value: string };

export interface Facts {
  readonly hp: number;
  readonly ap: number;
  readonly playDamage: number;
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

export interface Branch {
  readonly label: string;
  readonly discard: number;
  readonly body: Instruction;
}
export interface BranchChoice {
  readonly kind: "branchChoice";
  readonly next: Execution;
  readonly options: readonly Branch[];
}
export interface DiscardCost {
  readonly kind: "discardCost";
  readonly next: Execution;
  readonly count: number;
  readonly candidates: readonly number[];
}
