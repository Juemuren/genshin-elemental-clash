import type { createExecution } from "../../src/application/execution";
import type { createMatch } from "../../src/application/session";
import type { createTeamMatch } from "../../src/content/mode-engine";
import type { createModeMatch } from "../../src/content/mode-match";
import type { createEngine } from "../../src/engine";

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
