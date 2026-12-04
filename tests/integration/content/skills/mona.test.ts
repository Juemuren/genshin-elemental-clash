import { describe, expect, test } from "vitest";
import { playerView, startTraining } from "../../../../src/content/training";
import { card, playing, send } from "../../../fixtures/training";

describe("mona", () => {
  test("观星按指定顺序将牌放到牌顶和牌底", () => {
    const start = startTraining("mona", 33).state;
    const stage = send(start, { kind: "answer", option: "reveal", cards: [] });
    const [first, second] = playerView(stage).preview;
    const next = send(stage, {
      kind: "answer",
      option: "1",
      cards: [second.id, first.id],
    });
    expect(next.deck[0]).toEqual(second);
    expect(next.deck.at(-1)).toEqual(first);
  });

  test("水镜先于防御牌抵消无来源伤害", () => {
    const state = playing("mona");
    state.fighters[1].aura = "electro";
    state.fighters[0].hand = [
      card("elemental"),
      card("block", 1001),
      card("attack", 1002),
    ];
    const reaction = send(state, { kind: "play", card: 1000, target: 1 });
    expect(reaction.decision?.handler).toMatchObject({
      kind: "effect",
      id: "mirror",
    });
    const resolved = send(reaction, {
      kind: "answer",
      option: "spade",
      cards: [1001, 1002],
    });
    expect(resolved.fighters[0]).toMatchObject({ hp: 4, ap: 2 });
  });
});
