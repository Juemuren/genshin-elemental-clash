import * as Effect from "effect/Effect";
import { useEffect, useState } from "react";
import {
  configureModel,
  llmRuntime,
  serviceSettings,
} from "../../application/ai/llm-runtime";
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
    if (settings.llmBot)
      configureModel(settings.llmProvider, false, settings.llmProfile.sampling);
    return () => {
      llmRuntime.stop();
      serviceSettings.setState({ key: "" });
    };
  }, [settings.llmBot, settings.llmProvider, settings.llmProfile.sampling]);

  useEffect(
    () => llmRuntime.setTimeoutSeconds(settings.llmTimeout),
    [settings.llmTimeout],
  );

  useEffect(
    () => llmRuntime.setProfile(settings.llmProfile),
    [settings.llmProfile],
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
    setLlmBot(value: boolean) {
      update("llmBot", value);
    },
    setLlmProfile(patch: Partial<Settings["llmProfile"]>) {
      update("llmProfile", { ...settings.llmProfile, ...patch });
    },
    setLlmTimeout(value: Settings["llmTimeout"]) {
      update("llmTimeout", value);
    },
    setLlmProvider(value: Settings["llmProvider"]) {
      update("llmProvider", value);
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
    setBossKey(patch: Partial<Settings["bossKey"]>) {
      update("bossKey", { ...settings.bossKey, ...patch });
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
