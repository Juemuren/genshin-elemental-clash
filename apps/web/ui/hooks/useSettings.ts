import * as Effect from "effect/Effect";
import { useEffect, useState } from "react";
import {
  advanced,
  configureModel,
  remoteSettings,
} from "../../application/ai/runtime";
import { searchSettings } from "../../application/ai/search-runtime";
import { storageIssue, useSaves } from "../../application/saves";
import {
  type Hints,
  parseSettings,
  type Ratio,
  type SettingName,
  type Settings,
  settingSpecs,
} from "../../application/settings";
import { browserStorage, Storage } from "../../infrastructure/services";
import { runSync } from "../../infrastructure/tasks";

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

function writeSetting<K extends SettingName>(name: K, value: Settings[K]) {
  try {
    runSync(
      Effect.provide(
        Effect.flatMap(Storage, (storage) =>
          storage.setItem(
            settingSpecs[name].key,
            typeof value === "object" ? JSON.stringify(value) : String(value),
          ),
        ),
        browserStorage,
      ),
    );
  } catch (reason) {
    useSaves.setState({ error: storageIssue("settingFailed", reason) });
  }
}

export function useSettings() {
  const [settings, setSettings] = useState(() => parseSettings(readSetting));
  useEffect(() => {
    if (settings.advancedBot)
      configureModel(settings.botProvider, false, settings.botProfile.sampling);
    return () => {
      advanced.stop();
      remoteSettings.setState({ key: "" });
    };
  }, [
    settings.advancedBot,
    settings.botProvider,
    settings.botProfile.sampling,
  ]);

  useEffect(
    () => advanced.setTimeoutSeconds(settings.botTimeout),
    [settings.botTimeout],
  );

  useEffect(
    () => advanced.setProfile(settings.botProfile),
    [settings.botProfile],
  );

  useEffect(() => {
    searchSettings.setState({
      enabled: settings.mctsBot,
      profile: settings.mctsProfile,
    });
  }, [settings.mctsBot, settings.mctsProfile]);
  function update<K extends SettingName>(name: K, value: Settings[K]) {
    setSettings((current) => ({ ...current, [name]: value }));
    writeSetting(name, value);
  }

  return {
    ...settings,
    setMctsBot(value: boolean) {
      update("mctsBot", value);
    },
    setMctsProfile(value: Settings["mctsProfile"]) {
      update("mctsProfile", value);
    },
    setAdvancedBot(value: boolean) {
      update("advancedBot", value);
    },
    setBotProfile(patch: Partial<Settings["botProfile"]>) {
      update("botProfile", { ...settings.botProfile, ...patch });
    },
    setBotTimeout(value: Settings["botTimeout"]) {
      update("botTimeout", value);
    },
    setBotProvider(value: Settings["botProvider"]) {
      update("botProvider", value);
    },
    setRatio(value: Ratio) {
      update("ratio", value);
    },
    setLandscape(value: boolean) {
      update("landscape", value);
    },
    setAutoSelectTarget(value: boolean) {
      update("autoSelectTarget", value);
    },
    changeDevice(device: "keyboard" | "gamepad", enabled: boolean) {
      update(device, enabled);
    },
    changeHints(value: Hints) {
      update("hints", value);
    },
  };
}
export type SettingsState = ReturnType<typeof useSettings>;
