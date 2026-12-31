import { List, Pencil, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import {
  ChatFailure,
  chatEndpoint,
  listModels,
} from "../../../game/ai/chat-completions";
import {
  applyServiceConfig,
  llmRuntime,
  selectServicePreset,
  serviceConfig,
  serviceSettings,
  updateService,
} from "../../../game/ai/llm-runtime";
import { availablePresets } from "../../../game/ai/service-presets";
import { copy } from "../../../game/messages";
import type { ExactProps } from "../../../shared/exactProps";
import { choiceField } from "../../../shared/styles/choiceField";
import { spacing } from "../../../shared/styles/tokens";
import { IconButton } from "../../../shared/ui/Button";
import { HelpTip } from "../../../shared/ui/HelpTip";
import { ModelChoice, SettingChoice } from "./SettingChoice";

function ServiceModelField<P>({
  base,
  model,
  local,
  apiKey,
}: ExactProps<
  { base: string; model: string; local: boolean; apiKey: string },
  P
>) {
  const { t } = useTranslation();
  const [models, setModels] = useState<string[]>();
  const [error, setError] = useState<
    "settings.llm.modelFailed" | "settings.llm.modelAuthError"
  >();
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | undefined>(undefined);
  const valid = !!chatEndpoint(base, local) && (local || !!apiKey.trim());
  const load = useCallback(async () => {
    pending.current?.abort();
    const task = new AbortController();
    pending.current = task;
    setBusy(true);
    setError(undefined);
    try {
      const ids = await listModels({ base, local, key: apiKey }, task.signal);
      if (!task.signal.aborted) setModels(ids);
    } catch (cause) {
      if (!task.signal.aborted) {
        setModels([]);
        setError(
          cause instanceof ChatFailure && cause.kind === "authError"
            ? "settings.llm.modelAuthError"
            : "settings.llm.modelFailed",
        );
      }
    } finally {
      if (!task.signal.aborted) setBusy(false);
    }
  }, [base, local, apiKey]);
  useEffect(() => {
    setModels(undefined);
    setError(undefined);
    setBusy(false);
    setManual(false);
    // 远程列表会发送密钥，只在玩家点击刷新后请求。
    const timer =
      local && valid
        ? setTimeout(() => {
            if (!pending.current) void load();
          }, 350)
        : undefined;
    return () => {
      clearTimeout(timer);
      pending.current?.abort();
      pending.current = undefined;
    };
  }, [local, valid, load]);
  const available = !!models?.length;
  const label = copy(t, "settings.llm.modelName");
  return (
    <>
      <div
        css={{
          display: "flex",
          alignItems: "center",
          gap: spacing.xs,
          minWidth: 0,
        }}
      >
        <div
          css={{
            flex: 1,
            minWidth: 0,
            display: "grid",
            ...choiceField({ minHeight: 44, padding: "6px 12px" }, "input"),
          }}
        >
          {models?.length && !manual ? (
            <ModelChoice
              label={label}
              placeholder={copy(t, "settings.llm.modelChoose")}
              value={model}
              models={models}
              onChange={(value) => updateService({ model: value })}
            />
          ) : (
            <input
              aria-label={label}
              value={model}
              placeholder={
                models && !available && (local || !error)
                  ? copy(t, error ?? "settings.llm.modelEmpty")
                  : undefined
              }
              onChange={(e) => {
                if (busy || local) setManual(true);
                updateService({ model: e.target.value });
              }}
            />
          )}
        </div>
        {available && (
          <IconButton
            icon={manual ? List : Pencil}
            label={copy(
              t,
              manual ? "settings.llm.modelChoose" : "settings.llm.modelManual",
            )}
            onClick={() => setManual(!manual)}
          />
        )}
        <IconButton
          icon={RefreshCw}
          label={copy(t, "settings.llm.modelRefresh")}
          disabled={!valid || busy}
          onClick={() => void load()}
        />
      </div>
      {!local && error && <small role="alert">{copy(t, error)}</small>}
    </>
  );
}

export function ServiceEditor() {
  const { t } = useTranslation();
  const draft = useStore(serviceSettings);
  const { base, model, key, temperature, local } = draft;
  const errorId = useId();
  const invalidBase = base !== "" && !chatEndpoint(base, local);
  const ready = useStore(llmRuntime.state, (state) => state.kind === "ready");
  return (
    <aside>
      <div data-fields="">
        <span>{copy(t, "settings.llm.servicePreset")}</span>
        <SettingChoice
          name="servicePreset"
          label={copy(t, "settings.llm.servicePreset")}
          value={draft.preset}
          format={(key) => copy(t, `settings.llm.${key}`)}
          allowed={availablePresets(local)}
          onChange={selectServicePreset}
        />
        <span>
          {copy(t, "settings.llm.baseUrl")}
          <HelpTip
            label={copy(t, "common.helpLabel", {
              label: copy(t, "settings.llm.baseUrl"),
            })}
            text={copy(
              t,
              local ? "settings.llm.localHelp" : "settings.llm.baseHelp",
            )}
          />
        </span>
        <input
          aria-label={copy(t, "settings.llm.baseUrl")}
          aria-invalid={invalidBase}
          aria-describedby={invalidBase ? errorId : undefined}
          readOnly={draft.preset !== "customApi"}
          type="url"
          value={base}
          placeholder={local ? "http://localhost:…/v1" : "https://…/v1"}
          onChange={(e) => updateService({ base: e.target.value })}
        />
        {invalidBase && (
          <small id={errorId} role="alert">
            {copy(
              t,
              local ? "settings.llm.invalidLocal" : "settings.llm.invalidBase",
            )}
          </small>
        )}
        <span>{copy(t, "settings.llm.modelName")}</span>
        <ServiceModelField
          base={base}
          model={model}
          local={local}
          apiKey={key}
        />
        {!local && (
          <>
            <span>
              {copy(t, "settings.llm.apiKey")}
              <HelpTip
                label={copy(t, "common.helpLabel", {
                  label: copy(t, "settings.llm.apiKey"),
                })}
                text={copy(t, "settings.llm.keyHelp")}
              />
            </span>
            <input
              aria-label={copy(t, "settings.llm.apiKey")}
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => updateService({ key: e.target.value })}
            />
            <span>
              {copy(t, "settings.llm.effort")}
              <HelpTip
                label={copy(t, "common.helpLabel", {
                  label: copy(t, "settings.llm.effort"),
                })}
                text={copy(t, "settings.llm.effortHelp")}
              />
            </span>
            <SettingChoice
              name="effort"
              label={copy(t, "settings.llm.effort")}
              value={draft.effort}
              allowed={draft.efforts}
              format={(key) => copy(t, `settings.llm.${key}`)}
              onChange={(effort) => updateService({ effort })}
            />
          </>
        )}
        <span>
          {copy(t, "settings.llm.tokenLimit")}
          <HelpTip
            label={copy(t, "common.helpLabel", {
              label: copy(t, "settings.llm.tokenLimit"),
            })}
            text={copy(t, "settings.llm.limitHelp")}
          />
        </span>
        <input
          aria-label={copy(t, "settings.llm.tokenLimit")}
          type="number"
          min={1}
          step={1}
          value={draft.tokenLimit}
          onChange={(e) => updateService({ tokenLimit: e.target.value })}
        />
        <span>
          {copy(t, "settings.llm.temperature")}
          <HelpTip
            label={copy(t, "common.helpLabel", {
              label: copy(t, "settings.llm.temperature"),
            })}
            text={copy(t, "settings.llm.tempHelp")}
          />
        </span>
        <input
          aria-label={copy(t, "settings.llm.temperature")}
          type="number"
          min={0}
          max={2}
          step="any"
          value={temperature}
          onChange={(e) => updateService({ temperature: e.target.value })}
        />
      </div>
      <footer>
        {ready && (
          <strong
            role="status"
            css={{ alignSelf: "center", marginRight: "auto" }}
          >
            {copy(t, "settings.llm.ready")}
          </strong>
        )}
        {!local && (
          <button
            type="button"
            disabled={!key}
            onClick={() => updateService({ key: "" })}
          >
            {copy(t, "settings.llm.clearKey")}
          </button>
        )}
        <button
          type="button"
          disabled={ready || !serviceConfig(draft)}
          onClick={() => void applyServiceConfig()}
        >
          {copy(t, "settings.llm.applyConfig")}
        </button>
      </footer>
    </aside>
  );
}
