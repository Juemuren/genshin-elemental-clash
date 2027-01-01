import { useEffect, useState } from "react";
import type { SettingsState } from "../features/settings/useSettings";
import { ratios } from "../game/menuPreferences";
import type { Ratio } from "../game/preferences";

const stageHeight = 720;
const minStageWidth = Math.min(...Object.values(ratios));
const maxStageWidth = Math.max(...Object.values(ratios));

export function stageLayout(
  ratio: Ratio,
  width: number,
  height: number,
  rotated: boolean,
) {
  const viewWidth = rotated ? height : width;
  const viewHeight = rotated ? width : height;
  const stageWidth =
    ratio === "auto"
      ? Math.min(
          maxStageWidth,
          Math.max(minStageWidth, (viewWidth * stageHeight) / viewHeight),
        )
      : ratios[ratio];
  return {
    width: stageWidth,
    scale: Math.min(viewWidth / stageWidth, viewHeight / stageHeight),
  };
}

export function useViewport({
  ratio,
  landscape,
}: Pick<SettingsState, "ratio" | "landscape">) {
  const [size, setSize] = useState<[number, number]>(() => [
    innerWidth,
    innerHeight,
  ]);
  useEffect(() => {
    const resize = () => setSize([innerWidth, innerHeight]);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const [width, height] = size;
  const rotated =
    landscape && width < height && matchMedia("(pointer: coarse)").matches;
  const { width: stageWidth, scale } = stageLayout(
    ratio,
    width,
    height,
    rotated,
  );

  return {
    "data-rotated": rotated,
    style: {
      "--stage-scale": scale,
      width: stageWidth,
      transform: `translate(-50%, -50%) rotate(${rotated ? 90 : 0}deg) scale(${scale})`,
    },
  };
}
