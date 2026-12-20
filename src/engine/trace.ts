import type { Local } from "../../data/runtime/program";

export interface TraceEntry {
  readonly seq: number;
  readonly kind: "step" | "wait" | "done" | "finish";
  readonly program?: string;
  readonly self?: string;
  readonly instruction?: string;
  readonly command?: string;
  readonly remaining?: number;
  readonly locals?: readonly Local[];
  readonly seat?: number;
  readonly decision?: string;
  readonly handler?: string;
  readonly options?: number;
  readonly result?: string;
}
export type TraceSink = (entry: TraceEntry) => void;
