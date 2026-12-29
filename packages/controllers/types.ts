import type { DecisionRequest } from "@gec/content/mode-view";
import type { Action } from "@gec/engine/types";

export type {
  DecisionRequest,
  Player,
  PlayerState,
  VisibleSeat,
} from "@gec/content/mode-view";

export type Controller<T> = (request: DecisionRequest) => T;
export type BotController = (
  request: DecisionRequest,
  signal?: AbortSignal,
) => Action | Promise<Action>;
