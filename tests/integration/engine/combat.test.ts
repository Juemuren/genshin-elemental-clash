import { describe, expect, test } from "vitest";
import { dispatch, startTraining } from "../../../src/content/training";
import { card, playing, send } from "../../fixtures/training";

describe("防御与救援", () => {
  const defenses = [
    {
      name: "闪避可免费打出",
      responses: [{ prompt: "dodge", option: "1000" }],
      fighter: { hp: 6, sp: 1, ap: 6 },
      discarded: 1000,
    },
    {
      name: "格挡消耗 AP 并在 SP 前减伤",
      responses: [
        { prompt: "dodge", option: "pass" },
        { prompt: "guard", option: "1001" },
      ],
      fighter: { hp: 5, sp: 0, ap: 5 },
      discarded: 1001,
    },
  ] as const;

  test.each(defenses)("$name", ({ responses, fighter, discarded }) => {
    const state = startTraining("diluc", 73).state;
    state.fighters[0].hand = [card("闪避"), card("格挡", 1001)];
    state.fighters[0].sp = 1;
    state.stack.push({
      kind: "attack",
      hit: { source: 1, target: 0, amount: 3 },
    });

    let resolved = send(state, { kind: "draw", count: 0 });
    for (const { prompt, option } of responses) {
      expect(resolved.decision?.handler.kind).toBe(prompt);
      resolved = send(resolved, { kind: "answer", option, cards: [] });
    }
    expect(resolved.fighters[0]).toMatchObject(fighter);
    expect(resolved.discard).toContainEqual(
      expect.objectContaining({ id: discarded }),
    );
  });

  test("可打出救援牌，结算中可拒绝非法响应", () => {
    const state = playing("mona");
    state.fighters[0].hp = 1;
    state.fighters[0].hand = [card("元素攻击"), card("北地烟熏鸡", 1001)];
    state.fighters[1].aura = "electro";
    const dying = send(state, { kind: "play", card: 1000, target: 1 });
    expect(dying.decision?.handler.kind).toBe("rescue");
    expect(
      dispatch(dying, { kind: "answer", option: "1000", cards: [] }).ok,
    ).toBe(false);
    const rescued = send(dying, { kind: "answer", option: "1001", cards: [] });
    expect(rescued.fighters[0].hp).toBe(1);
  });

  test.each([
    { ap: 0, option: "1000", expectedHp: 6 },
    { ap: 0, option: "pass", expectedHp: 3 },
    { ap: 2, option: "pass", expectedHp: 5 },
  ])(
    "闪避的打出与使用各按自己的条件结算（AP $ap，响应 $option）",
    ({ ap, option, expectedHp }) => {
      const state = startTraining("diluc", 73).state;
      state.fighters[0].ap = ap;
      state.fighters[0].hand = [card("闪避")];
      state.stack.push({
        kind: "attack",
        hit: { source: 1, target: 0, amount: 3 },
      });

      let resolved = send(state, { kind: "draw", count: 0 });
      expect(resolved.decision?.handler.kind).toBe("dodge");
      resolved = send(resolved, { kind: "answer", option, cards: [] });
      if (ap === 2) {
        expect(resolved.decision?.handler.kind).toBe("guard");
        resolved = send(resolved, {
          kind: "answer",
          option: "1000",
          cards: [],
        });
      }
      expect(resolved.decision).toBeUndefined();
      expect(resolved.fighters[0]).toMatchObject({ hp: expectedHp, ap: 0 });
    },
  );
});
