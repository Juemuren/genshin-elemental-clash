import { expect, test } from "vitest";
import { duel } from "../../../src/application/lan/duel";

test("单挑按决策座位校验，过期操作不改变局面", () => {
  const { frame, submit } = duel("迪卢克", "琴", 42);
  const draw = { revision: 0, action: { kind: "draw", count: 0 } };
  const initial = frame(1);
  expect(initial.game.offers).toEqual([]);
  expect(initial.game.fighters[0].fighter).not.toHaveProperty("hand");
  expect(initial.game.player.hand).toHaveLength(4);
  expect(JSON.stringify(initial)).not.toMatch(
    /"(seed|deck|stack|discard|editablePiles|handler)":/,
  );
  expect(submit(1, draw)).toBe(false);
  expect(submit(0, { ...draw, seat: 1 })).toBe(false);
  expect(submit(0, { revision: 0, action: { kind: "draw", count: 99 } })).toBe(
    false,
  );
  expect(frame(1)).toEqual(initial);
  let revision = 0;
  for (const seat of [0, 1, 0, 1] as const) {
    expect(submit(seat, { revision: revision++, action: draw.action })).toBe(
      true,
    );
    expect(
      submit(seat, { revision: revision++, action: { kind: "end" } }),
    ).toBe(true);
  }
  expect(submit(0, draw)).toBe(false);
  expect(
    submit(0, {
      revision: revision++,
      action: { kind: "mode", option: "offerTruce" },
    }),
  ).toBe(true);
  const remote = frame(1);
  expect(remote.game.turn).toBe(0);
  expect(remote.game.waitingFor).toBeUndefined();
  expect(frame(0).game.offers).toEqual([]);
  const response = {
    revision,
    action: remote.game.offers.find((o) => o.action.kind === "answer")?.action,
  };
  expect(submit(0, response)).toBe(false);
  expect(submit(1, response)).toBe(true);
  expect(submit(1, response)).toBe(false);
  expect(frame(0).game.result).toBe("draw");
  expect(frame(1).game.result).toBe("draw");
});
