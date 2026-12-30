import { expect, test } from "vitest";
import { selectPerspective } from "../../src/application/match/view";

test("本地响应优先于手动视角，等待时保留仍可控制的座位", () => {
  expect(selectPerspective([1, 3], 1, 3)).toEqual({
    kind: "acting",
    viewingSeat: 1,
  });
  expect(selectPerspective([1, 3], 2, 3)).toMatchObject({
    kind: "watching",
    viewingSeat: 3,
  });
  expect(selectPerspective([1, 2], 0, 3).viewingSeat).toBe(1);
});
