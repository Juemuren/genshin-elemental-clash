import { expect, test } from "vitest";
import { parseRatio } from "../../ui/hooks/useSettings";
import { stageLayout } from "../../ui/hooks/useViewport";

test("预设宽高比按 720 像素舞台高度推导逻辑宽度", () => {
  expect(stageLayout("4:3", 640, 400, false)).toEqual({
    width: 960,
    scale: 400 / 720,
  });
  expect(stageLayout("3:2", 1080, 720, false)).toEqual({
    width: 1080,
    scale: 1,
  });
  expect(stageLayout("2:1", 1440, 720, false)).toEqual({
    width: 1440,
    scale: 1,
  });
  expect(stageLayout("20:9", 1600, 720, false)).toEqual({
    width: 1600,
    scale: 1,
  });
});

test("自适应按视口比例铺满舞台", () => {
  expect(stageLayout("auto", 700, 400, false)).toEqual({
    width: 1260,
    scale: 400 / 720,
  });
  expect(stageLayout("auto", 1280, 720, false)).toEqual({
    width: 1280,
    scale: 1,
  });
});

test("自适应旋转后按旋转后的视口计算", () => {
  expect(stageLayout("auto", 400, 700, true)).toEqual({
    width: 1260,
    scale: 400 / 720,
  });
  expect(stageLayout("4:3", 400, 700, true)).toEqual({
    width: 960,
    scale: 400 / 720,
  });
});

test("自适应把逻辑宽度限制在预设的最小与最大值之间", () => {
  expect(stageLayout("auto", 3200, 720, false)).toEqual({
    width: 1680,
    scale: 1,
  });
  expect(stageLayout("auto", 320, 720, false)).toEqual({
    width: 960,
    scale: 320 / 960,
  });
});

test("读取设置时保留合法预设，缺失或未知值回退到自适应", () => {
  expect(parseRatio("4:3")).toBe("4:3");
  expect(parseRatio("20:9")).toBe("20:9");
  expect(parseRatio("auto")).toBe("auto");
  expect(parseRatio(null)).toBe("auto");
  expect(parseRatio("40:9")).toBe("auto");
});
