import { useState } from "react";
import { useSaves } from "../../application/saves";
export const ratios = { "4:3": 960, "16:10": 1152, "16:9": 1280, "21:9": 1680 };
type Ratio = keyof typeof ratios;

// 浏览器可能禁用本地存储，设置仍可在本次会话中生效。
function readSetting(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    useSaves.setState({ error: { kind: "settingFailed" } });
  }
}

export function useSettings() {
  const [ratio, setRatio] = useState<Ratio>(() => {
    const saved = readSetting("display-ratio");
    return saved && Object.hasOwn(ratios, saved) ? (saved as Ratio) : "16:9";
  });
  const [landscape, setLandscape] = useState(
    () => readSetting("display-landscape") !== "false",
  );
  const [autoSelectTarget, setAutoSelectTarget] = useState(
    () => readSetting("auto-select-target") !== "false",
  );

  return {
    ratio,
    landscape,
    autoSelectTarget,
    setRatio(value: Ratio) {
      setRatio(value);
      writeSetting("display-ratio", value);
    },
    setLandscape(value: boolean) {
      setLandscape(value);
      writeSetting("display-landscape", String(value));
    },
    setAutoSelectTarget(value: boolean) {
      setAutoSelectTarget(value);
      writeSetting("auto-select-target", String(value));
    },
  };
}
export type SettingsState = ReturnType<typeof useSettings>;
