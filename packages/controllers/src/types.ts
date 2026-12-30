import type { DecisionRequest, PlayerState } from "@gec/content/mode-view";
import type { Action } from "@gec/engine/types";

export type {
  DecisionRequest,
  Player,
  PlayerState,
  VisibleSeat,
} from "@gec/content/mode-view";

export type Controller<T> = (request: DecisionRequest) => T;
export type BotController = {
  (request: DecisionRequest, signal?: AbortSignal): Action | Promise<Action>;
  /** 仅在引擎接受操作后通知该座位，结算可能还在等待其他角色响应。 */
  applied?(request: DecisionRequest, action: Action, after: PlayerState): void;
};
