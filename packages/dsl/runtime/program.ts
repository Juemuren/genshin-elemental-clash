import * as z from "zod";
import type { Instruction } from "../ir";
import type { Card } from "./game";

const name = z.string().min(1);
export const localSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("characters"),
    name,
    value: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("cards"),
    name,
    value: z.array(z.string()).readonly(),
  }),
  z.strictObject({ kind: z.literal("number"), name, value: z.int() }),
  z.strictObject({ kind: z.literal("character"), name, value: z.string() }),
  z.strictObject({ kind: z.literal("card"), name, value: z.string() }),
]);
export type Local = z.infer<typeof localSchema>;

export interface Facts {
  readonly activated?: readonly string[];
  readonly attached?: boolean;
  readonly lostHp?: number;
  readonly living?: number;
  readonly phaseAP?: number;
  readonly zoneCount?: (owner: "自己" | "阶段角色", pile?: string) => number;
  readonly hp: number;
  readonly ap: number;
  readonly playDamage: number;
  readonly available: number;
}
export interface Execution {
  readonly kind: "resolving";
  readonly program: string;
  readonly card?: Card;
  readonly self: string;
  readonly source?: string;
  readonly attackCard?: string;
  readonly locals: readonly Local[];
  readonly revealedCards?: readonly string[];
  readonly remaining: readonly Instruction[];
}

export type SelectionRequest = Omit<
  Extract<Instruction, { kind: "select" }>,
  "owner" | "chooser" | "count"
> & {
  owner: string;
  chooser: string;
  count: number;
  suitInstance?: string;
  rankInstance?: string;
  instances?: readonly string[];
};
export interface ResponseWait {
  readonly kind: "alternate";
  readonly position: string;
  readonly version: string;
  readonly first: string;
  readonly second: string;
  readonly next: Execution;
}
export interface TargetWait {
  readonly kind: "pickTarget";
  readonly next: Execution;
  readonly op: Extract<Instruction, { kind: "pickTarget" }>;
  readonly options: readonly (readonly number[])[];
}
export interface JudgmentWait {
  readonly next: Execution;
  readonly op: Extract<Instruction, { kind: "judge" }>;
}
export type DiscardRelay = {
  kind: "discardRelay";
  next: Execution;
  previous: number;
} & (
  | { mode: "extra"; op: Extract<Instruction, { kind: "extraDiscard" }> }
  | {
      mode: "others";
      op: Extract<Instruction, { kind: "relay" }>;
      remaining: readonly number[];
    }
);
export interface SelectionWait {
  readonly kind: "selection";
  readonly request: SelectionRequest;
  readonly next: Execution;
  readonly candidates: readonly number[];
}
export type Destination = (
  | { kind: "hand"; owner: string }
  | { kind: "top" | "bottom" }
) & { count: number };

export interface SplitWait {
  kind: "split";
  next: Execution;
  preview: number[];
  op:
    | { kind: "splitDeck"; group?: "花色" }
    | Extract<Instruction, { kind: "splitColor" }>;
}
export interface Allocation {
  readonly kind: "allocation";
  readonly source?: "discard";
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
