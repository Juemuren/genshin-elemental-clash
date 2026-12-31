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
import type { ExactProps } from "../../../shared/exactProps";
import { text } from "../../../shared/i18n/translator";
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
    | "app.settings.llm.modelFailed.error"
    | "app.settings.llm.modelAuthError.error"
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
            ? "app.settings.llm.modelAuthError.error"
            : "app.settings.llm.modelFailed.error",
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
  const label = text(t, "app.settings.llm.modelName.label");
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
              placeholder={text(t, "app.settings.llm.modelChoose.label")}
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
                  ? text(t, error ?? "app.settings.llm.modelEmpty.error")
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
            label={text(
              t,
              manual
                ? "app.settings.llm.modelChoose.label"
                : "app.settings.llm.modelManual.label",
            )}
            onClick={() => setManual(!manual)}
          />
        )}
        <IconButton
          icon={RefreshCw}
          label={text(t, "app.settings.llm.modelRefresh.action")}
          disabled={!valid || busy}
          onClick={() => void load()}
        />
      </div>
      {!local && error && <small role="alert">{text(t, error)}</small>}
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
        <span>{text(t, "app.settings.llm.servicePreset.label")}</span>
        <SettingChoice
          name="servicePreset"
          label={text(t, "app.settings.llm.servicePreset.label")}
          value={draft.preset}
          format={(key) => text(t, `app.settings.llm.${key}.option`)}
          allowed={availablePresets(local)}
          onChange={selectServicePreset}
        />
        <span>
          {text(t, "app.settings.llm.baseUrl.label")}
          <HelpTip
            label={text(t, "shared.help.accessibleName", {
              label: text(t, "app.settings.llm.baseUrl.label"),
            })}
            text={text(
              t,
              local
                ? "app.settings.llm.localHelp.hint"
                : "app.settings.llm.baseHelp.hint",
            )}
          />
        </span>
        <input
          aria-label={text(t, "app.settings.llm.baseUrl.label")}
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
            {text(
              t,
              local
                ? "app.settings.llm.invalidLocal.error"
                : "app.settings.llm.invalidBase.error",
            )}
          </small>
        )}
        <span>{text(t, "app.settings.llm.modelName.label")}</span>
        <ServiceModelField
          base={base}
          model={model}
          local={local}
          apiKey={key}
        />
        {!local && (
          <>
            <span>
              {text(t, "app.settings.llm.apiKey.label")}
              <HelpTip
                label={text(t, "shared.help.accessibleName", {
                  label: text(t, "app.settings.llm.apiKey.label"),
                })}
                text={text(t, "app.settings.llm.keyHelp.hint")}
              />
            </span>
            <input
              aria-label={text(t, "app.settings.llm.apiKey.label")}
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => updateService({ key: e.target.value })}
            />
            <span>
              {text(t, "app.settings.llm.effort.label")}
              <HelpTip
                label={text(t, "shared.help.accessibleName", {
                  label: text(t, "app.settings.llm.effort.label"),
                })}
                text={text(t, "app.settings.llm.effortHelp.hint")}
              />
            </span>
            <SettingChoice
              name="effort"
              label={text(t, "app.settings.llm.effort.label")}
              value={draft.effort}
              allowed={draft.efforts}
              format={(key) => text(t, `app.settings.llm.${key}.option`)}
              onChange={(effort) => updateService({ effort })}
            />
          </>
        )}
        <span>
          {text(t, "app.settings.llm.tokenLimit.label")}
          <HelpTip
            label={text(t, "shared.help.accessibleName", {
              label: text(t, "app.settings.llm.tokenLimit.label"),
            })}
            text={text(t, "app.settings.llm.limitHelp.hint")}
          />
        </span>
        <input
          aria-label={text(t, "app.settings.llm.tokenLimit.label")}
          type="number"
          min={1}
          step={1}
          value={draft.tokenLimit}
          onChange={(e) => updateService({ tokenLimit: e.target.value })}
        />
        <span>
          {text(t, "app.settings.llm.temperature.label")}
          <HelpTip
            label={text(t, "shared.help.accessibleName", {
              label: text(t, "app.settings.llm.temperature.label"),
            })}
            text={text(t, "app.settings.llm.tempHelp.hint")}
          />
        </span>
        <input
          aria-label={text(t, "app.settings.llm.temperature.label")}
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
            {text(t, "app.settings.llm.ready.status")}
          </strong>
        )}
        {!local && (
          <button
            type="button"
            disabled={!key}
            onClick={() => updateService({ key: "" })}
          >
            {text(t, "app.settings.llm.clearKey.action")}
          </button>
        )}
        <button
          type="button"
          disabled={ready || !serviceConfig(draft)}
          onClick={() => void applyServiceConfig()}
        >
          {text(t, "app.settings.llm.applyConfig.action")}
        </button>
      </footer>
    </aside>
  );
}
