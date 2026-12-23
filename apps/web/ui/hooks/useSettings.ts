import * as Effect from "effect/Effect";
import { useState } from "react";
import { storageIssue, useSaves } from "../../application/saves";
import { browserStorage, Storage } from "../../infrastructure/services";
import { runSync } from "../../infrastructure/tasks";
export const ratios = { "4:3": 960, "16:10": 1152, "16:9": 1280, "21:9": 1680 };
type Ratio = keyof typeof ratios;

// 浏览器可能禁用本地存储，设置仍可在本次会话中生效。
function readSetting(key: string) {
  try {
    return runSync(
      Effect.provide(
        Effect.flatMap(Storage, (storage) => storage.getItem(key)),
        browserStorage,
      ),
    );
  } catch {
    return null;
  }
}
function writeSetting(key: string, value: string) {
  try {
    runSync(
      Effect.provide(
        Effect.flatMap(Storage, (storage) => storage.setItem(key, value)),
        browserStorage,
      ),
    );
  } catch (reason) {
    useSaves.setState({ error: storageIssue("settingFailed", reason) });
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

  const [keyboard, setKeyboard] = useState(
    () => readSetting("control-keyboard") === "true",
  );
  const [gamepad, setGamepad] = useState(
    () => readSetting("control-gamepad") === "true",
  );
  const [hints, setHints] = useState<"keyboard" | "gamepad" | "none">(() => {
    const value = readSetting("control-hints");
    return value === "keyboard" || value === "gamepad" ? value : "none";
  });
  return {
    keyboard,
    gamepad,
    hints,
    changeDevice(device: "keyboard" | "gamepad", enabled: boolean) {
      (device === "keyboard" ? setKeyboard : setGamepad)(enabled);
      writeSetting(`control-${device}`, String(enabled));
    },
    changeHints(value: typeof hints) {
      setHints(value);
      writeSetting("control-hints", value);
    },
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
