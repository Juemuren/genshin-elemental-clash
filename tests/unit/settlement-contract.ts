import type { createExecution } from "../../apps/web/application/execution";
import type { createMatch } from "../../apps/web/application/session";
import type { createTeamMatch } from "../../packages/content/mode-engine";
import type { createModeMatch } from "../../packages/content/mode-match";
import type { createEngine } from "../../packages/engine";
import type {
  Control,
  SettledState,
  Transition,
} from "../../packages/engine/control";
import type {
  Action,
  ActionPrompt,
  Decision,
  ExecutionState,
  Frame,
  Result,
} from "../../packages/engine/types";

type Execution = ReturnType<typeof createExecution>;
type Match = ReturnType<typeof createMatch>;
type Layer =
  | ReturnType<typeof createEngine>
  | ReturnType<typeof createTeamMatch>
  | ReturnType<typeof createModeMatch>
  | Execution["engine"]
  | Match;

type RequirePromise<T extends Promise<unknown>> = T;
type RequireAbsent<T extends never> = T;
type LegacyKeys<T> = T extends unknown
  ? Extract<keyof T, "startAsync" | "dispatchAsync" | "execute">
  : never;

export type SettlementContract = [
  RequirePromise<ReturnType<Layer["start"]>>,
  RequirePromise<ReturnType<Layer["dispatch"]>>,
  RequirePromise<ReturnType<Execution["act"]>>,
  RequirePromise<ReturnType<Match["resume"]>>,
  RequireAbsent<LegacyKeys<Layer | Execution>>,
];

type Input<P extends ActionPrompt["kind"], A extends Action["kind"]> = {
  prompt: Extract<ActionPrompt, { kind: P }>;
  action: Extract<Action, { kind: A }>;
};
type RequireValid<T extends Transition> = T;

type RequireFalse<T extends false> = T;
export type ControlContract = [
  RequireFalse<
    { result: Result; decision: Decision; stack: [] } extends ExecutionState
      ? true
      : false
  >,
  RequireFalse<
    { result: Result; stack: [Frame] } extends ExecutionState ? true : false
  >,
  RequireAbsent<Extract<ExecutionState["stack"], Frame[]>>,
  RequireAbsent<Extract<SettledState, { result: string; decision: object }>>,
  RequireAbsent<Extract<SettledState, { result: string }>["stack"][number]>,
  RequireAbsent<Exclude<Action, Transition["action"]>>,
  RequireAbsent<Extract<Input<"draw", "play">, Transition>>,
  RequireAbsent<Extract<Input<"answer", "draw">, Transition>>,
  RequireAbsent<Extract<Input<"play", "answer">, Transition>>,
  RequireAbsent<
    Extract<
      keyof Extract<Control, { kind: "finished" }>,
      "frame" | "decision" | "prompt"
    >
  >,
  RequireValid<Input<"draw", "skill">>,
  RequireValid<Input<"play", "mode">>,
  RequireValid<Input<"answer", "answer">>,
];
