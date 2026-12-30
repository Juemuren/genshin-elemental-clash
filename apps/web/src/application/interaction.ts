import type { GameMessage, Offer } from "@gec/engine/types";

export type DecisionInput = {
  offers: readonly Offer[];
  decision?: GameMessage;
  activationSkill?: string;
  waitingFor?: number;
  result?: string;
};

export type Intent =
  | { kind: "waiting" }
  | { kind: "actions" }
  | { kind: "discard"; offer: Offer; required: number }
  | { kind: "response"; reason: GameMessage }
  | { kind: "chooseCards" }
  | { kind: "selection"; offer: Offer }
  | { kind: "distribution" };

export function decisionIntent(input: DecisionInput): Intent {
  const { offers, decision } = input;
  if (input.result || input.waitingFor !== undefined || !offers.length)
    return { kind: "waiting" };
  if (input.activationSkill) return { kind: "actions" };
  const discard = offers.find((o) => o.action.kind === "discard");
  if (discard?.selection)
    return {
      kind: "discard",
      offer: discard,
      required: discard.selection.count,
    };
  if (offers.some((o) => o.selection?.distribution))
    return { kind: "distribution" };
  // biome-ignore lint/nursery/useExhaustiveSwitchCases: 只识别需要专用交互的提示，其它提示继续根据候选操作判断。
  switch (decision?.kind) {
    case "selectCards":
      return { kind: "chooseCards" };
    case "auraResponse":
    case "useTrickResponse":
    case "dodgePrompt":
    case "guardPrompt":
    case "rescuePrompt":
    case "playResponse":
      return { kind: "response", reason: decision };
  }
  if (decision && offers.some((o) => o.responseCard !== undefined))
    return { kind: "response", reason: decision };
  const selections = offers.filter(
    (o) => o.selection && o.action.kind === "answer",
  );
  const [offer] = selections;
  if (offer && selections.length === 1 && !offer.targets?.length)
    return { kind: "selection", offer };
  return { kind: "actions" };
}
