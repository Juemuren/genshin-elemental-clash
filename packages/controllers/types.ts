import type { storyObjective } from "@gec/content/story";
import type {
  Action,
  ActionPrompt,
  Card,
  Fighter,
  NonEmptyArray,
  Offer,
  Phase,
  PreviewCard,
} from "@gec/engine/types";

export interface VisibleSeat {
  fighter: Omit<Fighter, "hand" | "piles"> & {
    piles: Record<string, PreviewCard[]>;
  };
  character?: string;
  deputy?: string;
  role?: string;
  team?: string;
  hidden: boolean;
  handCount: number;
  hp: number;
  ap: number;
  skills: string[];
  generals?: { shown: number };
}

export interface Player extends VisibleSeat {
  hand: Card[];
}

export interface PlayerState {
  mode: string;
  objective: string | ReturnType<typeof storyObjective>;
  seat: number;
  turn: number;
  lastTurn?: number;
  revealedSeats?: number[];
  round: number;
  phase: Phase;
  player: Player;
  fighters: VisibleSeat[];
  deckCount: number;
  discardCount: number;
}

export interface DecisionRequest {
  prompt: ActionPrompt;
  offers: NonEmptyArray<Offer>;
  state: PlayerState;
}

export type Controller<T> = (request: DecisionRequest) => T;
export type BotController = (
  request: DecisionRequest,
  signal?: AbortSignal,
) => Action | Promise<Action>;
