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
import type {
  Sampling,
  SamplingCapabilities,
} from "../../../application/ai/model";
import {
  battleStyles,
  chatStyles,
  examples,
} from "../../../application/ai/presets";
import { runProbe } from "../../../application/ai/probe";
import { decisionSample } from "../../../application/ai/sample";
import { availablePresets } from "../../../application/ai/service-presets";
import {
  ChatFailure,
  chatCompletion,
  chatEndpoint,
  listModels,
} from "../../../infrastructure/chat-completions";
import type { ExactProps } from "../../exactProps";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { choiceField } from "../../styles/choiceField";
import { spacing } from "../../styles/tokens";
import { Button, CloseButton, IconButton } from "../Button";
import { HelpTip } from "../HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../Panel";
import { ModelChoice, SettingChoice } from "./SettingChoice";

type ProfileProps = Pick<SettingsState, "llmProfile" | "setLlmProfile">;

export function BattleStyle<P>({
  llmProfile,
  setLlmProfile,
}: ExactProps<ProfileProps, P>) {
  const { t } = useTranslation();
  const { battleStyle, customBattleStyle } = llmProfile;

  const text =
    battleStyle === "custom" ? customBattleStyle : battleStyles[battleStyle];
  return (
    <>
      <div data-fields="">
        <span>{copy(t, "llm.stylePreset")}</span>
        <SettingChoice
          name="battleStyle"
          label={copy(t, "llm.stylePreset")}
          value={battleStyle}
          format={(key) => copy(t, `llm.${key}`)}
          onChange={(battleStyle) => setLlmProfile({ battleStyle })}
        />
      </div>
      <strong data-caption="">{copy(t, "llm.battlePrompt")}</strong>
      <textarea
        rows={8}
        aria-label={copy(t, "llm.battlePrompt")}
        value={text}
        readOnly={battleStyle !== "custom"}
        placeholder={copy(t, "llm.battlePlaceholder")}
        onChange={(e) => setLlmProfile({ customBattleStyle: e.target.value })}
      />
      {battleStyle !== "custom" && (
        <button
          type="button"
          onClick={() =>
            setLlmProfile({ battleStyle: "custom", customBattleStyle: text })
          }
        >
          {copy(t, "llm.editCopy")}
        </button>
      )}
    </>
  );
}

export function ChatStyle<P>({
  llmProfile,
  setLlmProfile,
}: ExactProps<ProfileProps, P>) {
  const { t } = useTranslation();
  const { chatStyle, customChatStyle } = llmProfile;
  const chatText =
    chatStyle === "custom" ? customChatStyle : chatStyles[chatStyle];
  return (
    <>
      {" "}
      <div data-fields="">
        <span>{copy(t, "llm.stylePreset")}</span>
        <SettingChoice
          name="chatStyle"
          label={copy(t, "llm.stylePreset")}
          value={chatStyle}
          format={(key) => copy(t, `llm.${key}`)}
          onChange={(chatStyle) => setLlmProfile({ chatStyle })}
        />
      </div>
      <strong data-caption="">{copy(t, "llm.chatPrompt")}</strong>
      <textarea
        rows={8}
        aria-label={copy(t, "llm.chatPrompt")}
        readOnly={chatStyle !== "custom"}
        value={chatText}
        onChange={(event) =>
          setLlmProfile({ customChatStyle: event.target.value })
        }
      />
      {chatStyle !== "custom" && (
        <button
          type="button"
          onClick={() =>
            setLlmProfile({ chatStyle: "custom", customChatStyle: chatText })
          }
        >
          {copy(t, "llm.editCopy")}
        </button>
      )}
    </>
  );
}

export function SamplingEditor<P>({
  llmProfile,
  setLlmProfile,
  capabilities,
}: ExactProps<ProfileProps & { capabilities?: SamplingCapabilities }, P>) {
  const { t } = useTranslation();
  const current = llmProfile.sampling;
  const { limits, modes } = capabilities ?? {};
  const numeric = current && "temperature" in current ? current : undefined;
  const [temperature, setTemperature] = useState(
    String(numeric?.temperature ?? limits?.defaultTemperature ?? 0),
  );
  const [topK, setTopK] = useState(
    String(numeric?.topK ?? limits?.defaultTopK ?? 1),
  );
  function apply(sampling?: Sampling) {
    setLlmProfile({ sampling });
  }
  return (
    <>
      {(modes?.length || limits) && (
        <span data-caption="">{copy(t, "llm.sampling")}</span>
      )}
      {modes?.length ? (
        <SettingChoice
          name="sampling"
          label={copy(t, "llm.sampling")}
          value={
            current && "samplingMode" in current
              ? current.samplingMode
              : "default"
          }
          allowed={["default", ...modes]}
          format={(key) => copy(t, `llm.${key}`)}
          onChange={(mode) =>
            apply(mode === "default" ? undefined : { samplingMode: mode })
          }
        />
      ) : null}
      {limits && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            apply({ temperature: Number(temperature), topK: Number(topK) });
          }}
        >
          <label>
            {copy(t, "llm.temperature")}
            <input
              type="number"
              required
              min={0}
              max={limits.maxTemperature}
              step="any"
              value={temperature}
              onChange={(e) => setTemperature(e.target.value)}
            />
          </label>
          <label>
            {copy(t, "llm.topK")}
            <input
              type="number"
              required
              min={1}
              max={limits.maxTopK}
              step={1}
              value={topK}
              onChange={(e) => setTopK(e.target.value)}
            />
          </label>
          <button type="submit">{copy(t, "llm.apply")}</button>
        </form>
      )}
      {current && (
        <button type="button" onClick={() => apply()}>
          {copy(t, "llm.resetSampling")}
        </button>
      )}
    </>
  );
}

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
function ProbeCaption<P>({
  label,
  value,
  source,
}: ExactProps<{ label: string; value: string; source?: string }, P>) {
  const { t } = useTranslation();
  const preview = useRef<HTMLDialogElement>(null);
  return (
    <>
      <div
        data-caption=""
        css={{
          display: "flex",
          alignItems: "center",
          gap: spacing.sm,
          flexWrap: "wrap",
        }}
      >
        <strong>{label}</strong>
        {source && <small css={{ color: "var(--text-muted)" }}>{source}</small>}
        <div css={{ marginLeft: "auto" }}>
          <Button
            type="button"
            aria-haspopup="dialog"
            aria-label={`${copy(t, "llm.expand")} ${label}`}
            disabled={!value.trim()}
            onClick={() => preview.current?.showModal()}
          >
            {copy(t, "llm.expand")}
          </Button>
        </div>
      </div>
      <Panel
        ref={preview}
        onClose={(event) => event.stopPropagation()}
        layout={{ width: 960, height: 760, scroll: "body" }}
        aria-label={label}
      >
        <PanelHeader>
          <strong>{label}</strong>
          <CloseButton
            label={copy(t, "common.close")}
            onClick={() => preview.current?.close()}
          />
        </PanelHeader>
        <PanelScrollBody>
          <p>{value}</p>
        </PanelScrollBody>
      </Panel>
    </>
  );
}
type ProbeResult = (
  | Awaited<ReturnType<typeof runProbe>>
  | { kind: "probeFailed"; detail: string }
) & { tokens?: number; reasoningTokens?: number; legal?: boolean };
export function Probe<P>({
  llmProfile,
  setLlmProfile,
  ready,
  service,
  llmTimeout,
}: ExactProps<
  ProfileProps &
    Pick<SettingsState, "llmTimeout"> & { ready: boolean; service: boolean },
  P
>) {
  const { t } = useTranslation();
  const [selected, select] = useState<
    keyof typeof examples | "sample" | "custom"
  >("draw");
  const draft = useStore(serviceSettings);
  const config = serviceConfig(draft);
  const [sample, setSample] =
    useState<Awaited<ReturnType<typeof decisionSample>>>();
  const [result, show] = useState<ProbeResult>();
  const pending = useRef<AbortController | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const isSample = selected === "sample";
  const presetSource = isSample
    ? copy(t, "llm.battleSample")
    : copy(t, "llm.simulated");
  const presets = { ...examples, sample, custom: undefined };
  const preset = presets[selected];
  const prompt = preset?.prompt ?? (isSample ? "" : llmProfile.testPrompt);
  const customSchema = isSample ? "" : llmProfile.testSchema;
  const schema = preset ? JSON.stringify(preset.schema, null, 2) : customSchema;
  const available = service ? !!config : ready;
  useEffect(
    () =>
      serviceSettings.subscribe(() => {
        pending.current?.abort();
        setBusy(false);
        show(undefined);
      }),
    [],
  );
  useEffect(() => {
    if (!isSample) return;
    pending.current?.abort();
    setBusy(false);
    let current = true;
    setSample(undefined);
    show(undefined);
    decisionSample(llmProfile).then(
      (value) => {
        if (current) setSample(value);
      },
      () => {
        if (current) show({ kind: "probeFailed", detail: "" });
      },
    );
    return () => {
      current = false;
    };
  }, [isSample, llmProfile]);
  useEffect(() => () => pending.current?.abort(), []);
  function cancel() {
    pending.current?.abort();
    pending.current = undefined;
    setBusy(false);
  }
  async function run() {
    const task = new AbortController();
    pending.current = task;
    show(undefined);
    setBusy(true);
    try {
      let tokens: number | undefined;
      let reasoningTokens: number | undefined;
      const generate: typeof llmRuntime.test = async (request, signal) => {
        if (!config) throw new ChatFailure("networkError");
        const reply = await chatCompletion(
          { ...config, timeoutMs: Number(llmTimeout) * 1000 },
          request,
          signal,
        );
        tokens = reply.tokens;
        reasoningTokens = reply.reasoningTokens;
        return reply.text;
      };
      const value = await runProbe(
        service ? generate : llmRuntime.test,
        prompt,
        schema,
        task.signal,
      );
      task.signal.throwIfAborted();
      const legal =
        isSample && sample && value.kind === "passed"
          ? await sample.accepts(value.text)
          : undefined;
      if (!task.signal.aborted)
        show({ ...value, tokens, reasoningTokens, legal });
    } catch (error) {
      if (!task.signal.aborted)
        show({
          kind: "probeFailed",
          detail:
            error instanceof ChatFailure
              ? [
                  copy(
                    t,
                    draft.local && error.kind === "networkError"
                      ? "llm.localNetwork"
                      : `llm.${error.kind}`,
                  ),
                  error.status,
                ].join(" ")
              : String(error),
        });
    } finally {
      if (!task.signal.aborted && pending.current === task) {
        pending.current = undefined;
        setBusy(false);
      }
    }
  }
  return (
    <>
      <div data-fields="">
        <span>
          {copy(t, "llm.example")}
          <HelpTip
            label={copy(t, "common.helpLabel", {
              label: copy(t, "llm.example"),
            })}
            text={copy(t, "llm.sampleHelp")}
          />
        </span>
        <SettingChoice
          name="example"
          label={copy(t, "llm.example")}
          disabled={busy}
          value={selected}
          format={(key) => copy(t, `llm.${key}`)}
          onChange={(key) => {
            select(key);
            show(undefined);
          }}
        />
      </div>
      <ProbeCaption
        label={copy(t, "llm.prompt")}
        value={prompt}
        source={selected === "custom" ? copy(t, "llm.custom") : presetSource}
      />
      <textarea
        aria-label={copy(t, "llm.prompt")}
        rows={6}
        value={prompt}
        readOnly={selected !== "custom" || busy}
        onChange={(e) => {
          show(undefined);
          setLlmProfile({ testPrompt: e.target.value });
        }}
      />
      <ProbeCaption label={copy(t, "llm.constraint")} value={schema} />
      <textarea
        aria-label={copy(t, "llm.constraint")}
        rows={7}
        spellCheck={false}
        value={schema}
        placeholder={copy(t, "llm.optional")}
        readOnly={selected !== "custom" || busy}
        onChange={(e) => {
          show(undefined);
          setLlmProfile({ testSchema: e.target.value });
        }}
      />
      <footer>
        {preset && (
          <button
            type="button"
            css={{ marginRight: "auto" }}
            disabled={busy}
            onClick={() => {
              setLlmProfile({ testPrompt: prompt, testSchema: schema });
              select("custom");
              show(undefined);
            }}
          >
            {copy(t, "llm.editCopy")}
          </button>
        )}
        <div css={{ display: "flex", alignItems: "center", gap: spacing.sm }}>
          {busy && <strong>{copy(t, "llm.running")}</strong>}
          {!busy && service && !draft.local && (
            <small>{copy(t, "llm.remoteNotice")}</small>
          )}
          {!busy && !service && !ready && (
            <small>{copy(t, "llm.notReady")}</small>
          )}
          {busy ? (
            <button type="button" onClick={cancel}>
              {copy(t, "common.cancel")}
            </button>
          ) : (
            <button
              type="button"
              disabled={!available || !prompt.trim()}
              onClick={run}
            >
              {copy(t, "llm.run")}
            </button>
          )}
        </div>
      </footer>
      {result && (
        <div
          aria-live="polite"
          css={{
            display: "grid",
            gap: spacing.sm,
            minWidth: 0,
            marginTop: spacing.xs,
            borderTop: "1px solid var(--border)",
            paddingTop: spacing.md,
          }}
        >
          <strong>
            {copy(t, `llm.${result.kind}`)}
            {result.legal !== undefined &&
              ` · ${result.legal ? copy(t, "llm.legal") : copy(t, "llm.illegal")}`}
          </strong>
          {"ms" in result && (
            <small>
              {copy(t, "llm.elapsed", { ms: result.ms })}
              {service &&
                ` · ${copy(t, "llm.tokens")} ${result.tokens ?? copy(t, "llm.unknownUsage")}`}
              {service &&
                result.reasoningTokens !== undefined &&
                copy(t, "llm.reasoningTokens", {
                  count: result.reasoningTokens,
                })}
            </small>
          )}
          {"detail" in result && result.detail && <pre>{result.detail}</pre>}
          {"text" in result && (
            <pre>{result.text || copy(t, "llm.emptyResponse")}</pre>
          )}
        </div>
      )}
    </>
  );
}
