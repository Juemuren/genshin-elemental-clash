import { List, Pencil, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import {
  applyServiceConfig,
  llmRuntime,
  selectServicePreset,
  serviceConfig,
  serviceSettings,
  updateService,
} from "../../../application/ai/llm-runtime";
import { availablePresets } from "../../../application/ai/service-presets";
import {
  ChatFailure,
  chatEndpoint,
  listModels,
} from "../../../infrastructure/chat-completions";
import type { ExactProps } from "../../exactProps";
import { copy } from "../../i18n";
import { choiceField } from "../../styles/choiceField";
import { spacing } from "../../styles/tokens";
import { IconButton } from "../Button";
import { HelpTip } from "../HelpTip";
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
    "llm.modelFailed" | "llm.modelAuthError"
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
            ? "llm.modelAuthError"
            : "llm.modelFailed",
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
  const label = copy(t, "llm.modelName");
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
              placeholder={copy(t, "llm.modelChoose")}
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
                  ? copy(t, error ?? "llm.modelEmpty")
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
            label={copy(t, manual ? "llm.modelChoose" : "llm.modelManual")}
            onClick={() => setManual(!manual)}
          />
        )}
        <IconButton
          icon={RefreshCw}
          label={copy(t, "llm.modelRefresh")}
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
        <span>{copy(t, "llm.servicePreset")}</span>
        <SettingChoice
          name="servicePreset"
          label={copy(t, "llm.servicePreset")}
          value={draft.preset}
          format={(key) => copy(t, `llm.${key}`)}
          allowed={availablePresets(local)}
          onChange={selectServicePreset}
        />
        <span>
          {copy(t, "llm.baseUrl")}
          <HelpTip
            label={copy(t, "common.helpLabel", {
              label: copy(t, "llm.baseUrl"),
            })}
            text={copy(t, local ? "llm.localHelp" : "llm.baseHelp")}
          />
        </span>
        <input
          aria-label={copy(t, "llm.baseUrl")}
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
            {copy(t, local ? "llm.invalidLocal" : "llm.invalidBase")}
          </small>
        )}
        <span>{copy(t, "llm.modelName")}</span>
        <ServiceModelField
          base={base}
          model={model}
          local={local}
          apiKey={key}
        />
        {!local && (
          <>
            <span>
              {copy(t, "llm.apiKey")}
              <HelpTip
                label={copy(t, "common.helpLabel", {
                  label: copy(t, "llm.apiKey"),
                })}
                text={copy(t, "llm.keyHelp")}
              />
            </span>
            <input
              aria-label={copy(t, "llm.apiKey")}
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => updateService({ key: e.target.value })}
            />
            <span>
              {copy(t, "llm.effort")}
              <HelpTip
                label={copy(t, "common.helpLabel", {
                  label: copy(t, "llm.effort"),
                })}
                text={copy(t, "llm.effortHelp")}
              />
            </span>
            <SettingChoice
              name="effort"
              label={copy(t, "llm.effort")}
              value={draft.effort}
              allowed={draft.efforts}
              format={(key) => copy(t, `llm.${key}`)}
              onChange={(effort) => updateService({ effort })}
            />
          </>
        )}
        <span>
          {copy(t, "llm.tokenLimit")}
          <HelpTip
            label={copy(t, "common.helpLabel", {
              label: copy(t, "llm.tokenLimit"),
            })}
            text={copy(t, "llm.limitHelp")}
          />
        </span>
        <input
          aria-label={copy(t, "llm.tokenLimit")}
          type="number"
          min={1}
          step={1}
          value={draft.tokenLimit}
          onChange={(e) => updateService({ tokenLimit: e.target.value })}
        />
        <span>
          {copy(t, "llm.temperature")}
          <HelpTip
            label={copy(t, "common.helpLabel", {
              label: copy(t, "llm.temperature"),
            })}
            text={copy(t, "llm.tempHelp")}
          />
        </span>
        <input
          aria-label={copy(t, "llm.temperature")}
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
            {copy(t, "llm.ready")}
          </strong>
        )}
        {!local && (
          <button
            type="button"
            disabled={!key}
            onClick={() => updateService({ key: "" })}
          >
            {copy(t, "llm.clearKey")}
          </button>
        )}
        <button
          type="button"
          disabled={ready || !serviceConfig(draft)}
          onClick={() => void applyServiceConfig()}
        >
          {copy(t, "llm.applyConfig")}
        </button>
      </footer>
    </aside>
  );
}
