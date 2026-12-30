import { draftLocalMatch } from "@gec/content/mode-setup";
import { modeTemplates } from "@gec/data/modes";
import { requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { assignBots } from "../../../src/application/room";

function mode(name: string) {
  const value = modeTemplates.get(name);
  if (!value) throw new Error(name);
  return value;
}

const duel = mode("单挑模式");
const war = mode("国战模式");
const god = mode("弑神模式");
const identity = mode("身份模式");

test("抽到主公后按围坐顺序旋转人机和玩家", () => {
  const draft = draftLocalMatch(identity, 3, 0, 0x80000000);
  expect(draft.seats[2]?.local).toBe(true);
  expect(assignBots(draft, ["basicBot", "idleBot"]).bots).toEqual({
    0: "basicBot",
    1: "idleBot",
  });
});

test("弑神模式中同一人机控制的多个座位使用相同策略", () => {
  const draft = draftLocalMatch(god, 3, 2, 42);

  expect(assignBots(draft, ["idleBot", "basicBot"]).bots).toEqual({
    0: "idleBot",
    1: "basicBot",
    3: "basicBot",
  });
});

test.each([duel, god, war])(
  "$名称 固定座位和随机排座都保留玩家与人机归属",
  (mode) => {
    const count = mode.阵营.人数[1];
    const bots = Array.from({ length: count - 1 }, (_, i) =>
      i % 2 ? ("basicBot" as const) : ("idleBot" as const),
    );
    for (const shuffleSeed of [undefined, 0]) {
      const draft = draftLocalMatch(mode, count, 1, 42, undefined, {
        shuffleSeed,
      });
      const assigned = assignBots(draft, bots);
      expect(requireAt(draft.seats, 0, "选角座位").player === 0).toBe(
        shuffleSeed === undefined,
      );
      for (const [i, s] of draft.seats.entries()) {
        expect(s.local).toBe(s.player === 1);
        expect(assigned.bots[i]).toBe(
          s.local ? undefined : bots[s.player === 0 ? 0 : s.player - 1],
        );
      }
    }
  },
);
test("身份先发给玩家，随机围坐不改身份，固定围坐只旋转编号", () => {
  const seats = (shuffleSeed?: number) =>
    draftLocalMatch(identity, 8, 3, 42, undefined, {
      lordSeed: 2 ** 31,
      shuffleSeed,
    }).seats;
  const fixed = seats();
  const randomized = seats(0);
  expect(fixed.map((s) => s.player)).toEqual([4, 5, 6, 7, 0, 1, 2, 3]);
  expect(randomized.map((s) => s.player)).not.toEqual(
    fixed.map((s) => s.player),
  );
  expect(randomized[0]?.role).toBe("主公");
  for (const s of randomized)
    expect(s.role).toBe(fixed.find((f) => f.player === s.player)?.role);
});
