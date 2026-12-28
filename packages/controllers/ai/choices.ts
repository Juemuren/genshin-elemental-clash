import type { Offer } from "@gec/engine/types";

// 主动议和被拒后会回到原来的决策，反复发起无法推进对局。
export function botOffers(offers: readonly Offer[]) {
  return offers.filter(
    ({ action }) =>
      action.kind !== "surrender" &&
      !(action.kind === "mode" && action.option === "offerTruce"),
  );
}
