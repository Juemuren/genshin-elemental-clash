import type { createModeMatch } from "@gec/content/mode-match";
import type { createTeamMatch } from "@gec/content/testing";
import type { createEngine } from "@gec/engine";
import type { Control, SettledState, Transition } from "@gec/engine/control";
import type {
  Action,
  ActionPrompt,
  Decision,
  EventMessage,
  ExecutionState,
  Frame,
  GameEvent,
  GameMessage,
  HiddenCard,
  Result,
} from "@gec/engine/types";
import type { createExecution } from "../../src/game/execution/execution";
import type { createMatch } from "../../src/game/execution/session";
import type {
  formatEvent,
  LogLine,
} from "../../src/game/messages/event-formats";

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

type Duel = Extract<EventMessage, { kind: "duel" }>;

export type SettlementContract = [
  RequireFalse<ReturnType<typeof formatEvent> extends LogLine ? false : true>,
  RequireAbsent<
    Extract<GameEvent["message"], { kind: "endPlay" | "selectCards" | "card" }>
  >,
  RequireFalse<
    Omit<Duel, "second"> extends GameEvent["message"] ? true : false
  >,
  RequireFalse<
    {
      kind: "reacted";
      reaction: string;
      character: string;
    } extends GameEvent["message"]
      ? true
      : false
  >,
  RequireFalse<
    HiddenCard extends Parameters<Match["costAt"]>[2] ? true : false
  >,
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
type Conversion = {
  kind: "skill";
  skill: string;
  cards: number[];
  当作: string;
};
type UseMessage = Extract<GameMessage, { kind: "played" | "convertedUse" }>;
type Guard = Extract<Decision["handler"], { kind: "guard" }>;
export type CardUseContract = [
  RequireFalse<Conversion extends Action ? true : false>,
  RequireFalse<Conversion & { targets: [] } extends Action ? true : false>,
  RequireFalse<
    [] extends Extract<Action, { kind: "play" }>["targets"] ? true : false
  >,
  RequireFalse<[] extends UseMessage["characters"] ? true : false>,
  RequireFalse<undefined extends UseMessage["characters"] ? true : false>,
  RequireFalse<undefined extends Guard["hit"]["source"] ? true : false>,
];

export type ControlContract = [
  RequireFalse<[] extends Decision["options"] ? true : false>,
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
