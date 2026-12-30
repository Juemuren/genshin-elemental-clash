import { expect, test } from "vitest";
import { isKnownCard } from "../../src/runtime/game";

test("识别旧存档中的暗牌和放置者可见的背面牌", () => {
  const legacy = { id: 1, faceDown: true, kind: "", suit: "", rank: 0 };
  expect(isKnownCard(legacy)).toBe(false);
  expect(
    isKnownCard({
      id: 1,
      kind: "普通攻击",
      suit: "heart",
      rank: 5,
      faceDown: true,
    }),
  ).toBe(true);
});
