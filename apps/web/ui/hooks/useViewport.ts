import { useEffect, useState } from "react";
import { ratios, type SettingsState } from "./useSettings";
export function useViewport({ ratio, landscape }: SettingsState) {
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
  const scale = Math.min(
    (rotated ? height : width) / ratios[ratio],
    (rotated ? width : height) / 720,
  );

  return {
    "data-rotated": rotated,
    style: {
      "--stage-scale": scale,
      width: ratios[ratio],
      transform: `translate(-50%, -50%) rotate(${rotated ? 90 : 0}deg) scale(${scale})`,
    },
  };
}
