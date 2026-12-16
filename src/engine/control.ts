import { type Resolution, selectCards } from "./core";
import { characterId } from "./dsl";
import type { Action, ActionPrompt, Decision, Frame, Result } from "./types";

type TurnPrompt = Exclude<ActionPrompt, { kind: "answer" }>;

// 从既有快照派生，避免持久化第二份可能失去同步的控制状态。
export type Control =
  | { readonly kind: "finished"; readonly result: Result }
  | { readonly kind: "waiting"; readonly decision: Decision }
  | { readonly kind: "turn"; readonly prompt: TurnPrompt }
  | { readonly kind: "resolving"; readonly frame: Frame };

export function excessHand(game: Resolution) {
  const { state } = game;
  const { hand, hp, ap } = state.fighters[state.turn];
  const { adjustment, override } = game.modifiers(state.turn, {
    种类: "计算持牌上限",
    角色: characterId(game, state.turn),
  });
  return Math.max(
    0,
    hand.length - Math.max(0, override ?? hp + ap + adjustment),
  );
}

function turnPrompt(game: Resolution): TurnPrompt | undefined {
  const { state } = game;
  switch (state.phase) {
    case "draw":
      return { kind: "draw", skip: { kind: "draw", count: 0 } };
    case "play":
      return { kind: "play", end: { kind: "end" } };
    case "discard": {
      const count = excessHand(game);
      if (count)
        return {
          kind: "discard",
          selection: selectCards(state.fighters[state.turn].hand, count),
        };
    }
  }
}

export function controlOf(
  game: Resolution,
  source: "snapshot" | "settling",
): Control {
  const { state } = game;
  if (state.result) return { kind: "finished", result: state.result };
  // 决策会暂停尚未执行的栈帧，回答前不能取走栈顶。
  if (state.decision) return { kind: "waiting", decision: state.decision };
  // 已交出的局面可以带有下一步待处理的帧。只有执行中的结算器消费它们。
  const frame = source === "settling" ? state.stack.at(-1) : undefined;
  if (frame) return { kind: "resolving", frame };
  if (state.fighters[state.turn].dead)
    return { kind: "resolving", frame: { kind: "nextTurn" } };
  const prompt = turnPrompt(game);
  return prompt
    ? { kind: "turn", prompt }
    : { kind: "resolving", frame: { kind: "advance" } };
}

const allowed = {
  draw: ["draw", "skill", "mode"],
  play: ["play", "end", "point", "skill", "mode"],
  discard: ["discard", "skill", "mode"],
  answer: ["answer"],
} as const satisfies Record<ActionPrompt["kind"], readonly Action["kind"][]>;

type PromptTransition = {
  [K in ActionPrompt["kind"]]: {
    readonly prompt: Extract<ActionPrompt, { kind: K }>;
    readonly action: Extract<Action, { kind: (typeof allowed)[K][number] }>;
  };
}[ActionPrompt["kind"]];

export type Transition =
  | PromptTransition
  | {
      readonly prompt?: never;
      readonly action: Extract<Action, { kind: "surrender" }>;
    };

function matchesPrompt(input: {
  prompt: ActionPrompt;
  action: Action;
}): input is PromptTransition {
  return allowed[input.prompt.kind].some((kind) => kind === input.action.kind);
}

// 仅在校验座位、费用及候选之后调用。投降可以独立于主决策出现。
export function transitionFor(
  prompt: ActionPrompt | undefined,
  action: Action,
): Transition | undefined {
  if (action.kind === "surrender") return { action };
  if (!prompt) return;
  const input = { prompt, action };
  if (matchesPrompt(input)) return input;
}
