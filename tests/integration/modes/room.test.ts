import { expect, test } from "vitest";
import god from "../../../data/modes/弑神模式";
import identity from "../../../data/modes/身份模式";
import { assignBots } from "../../../src/application/room";
import { draftLocalMatch } from "../../../src/content/mode-setup";
import { basic, idle } from "../../../src/controllers";

test("随机排座后人机按房间顺序跳过本地玩家", () => {
  const draft = draftLocalMatch(identity, 3, 0, 0x80000000);
  expect(draft.seats[1].local).toBe(true);
  expect(assignBots(draft, ["basicBot", "idleBot"]).bots).toEqual({
    0: basic,
    2: idle,
  });
});

test("弑神模式中同一人机控制的多个座位使用相同策略", () => {
  const draft = draftLocalMatch(god, 3, 2, 42);
  const groups = god.阵营.控制分配?.[3];
  expect(assignBots(draft, ["idleBot", "basicBot"], groups, 2).bots).toEqual({
    0: idle,
    1: basic,
    3: basic,
  });
});
