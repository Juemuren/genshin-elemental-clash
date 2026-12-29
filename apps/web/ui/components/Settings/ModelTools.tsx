import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import {
  applyRemoteConfig,
  llmRuntime,
  remoteConfig,
  remoteSettings,
  selectRemotePreset,
  updateRemote,
} from "../../../application/ai/llm-runtime";
import type {
  Sampling,
  SamplingCapabilities,
} from "../../../application/ai/model";
import { examples, styles } from "../../../application/ai/presets";
import { runProbe } from "../../../application/ai/probe";
import { decisionSample } from "../../../application/ai/sample";
import {
  ChatFailure,
  chatCompletion,
  chatEndpoint,
} from "../../../infrastructure/chat-completions";
import type { ExactProps } from "../../exactProps";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { spacing } from "../../styles/tokens";
import { HelpTip } from "../HelpTip";
import { SettingChoice } from "./SettingChoice";

type ProfileProps = Pick<SettingsState, "llmProfile" | "setLlmProfile">;

export function PlayStyle<P>({
  llmProfile,
  setLlmProfile,
}: ExactProps<ProfileProps, P>) {
  const { t } = useTranslation();
  const { style, custom } = llmProfile;
  const text = style === "custom" ? custom : styles[style];
  return (
    <>
      <div data-fields="">
        <span>{copy(t, "llm.personality")}</span>
        <SettingChoice
          name="style"
          label={copy(t, "llm.personality")}
          value={style}
          format={(key) => copy(t, `llm.${key}`)}
          onChange={(style) => setLlmProfile({ style })}
        />
      </div>
      <strong data-caption="">{copy(t, "llm.personaPrompt")}</strong>
      <textarea
        rows={8}
        aria-label={copy(t, "llm.personaPrompt")}
        value={text}
        readOnly={style !== "custom"}
        placeholder={copy(t, "llm.personaPlaceholder")}
        onChange={(e) => setLlmProfile({ custom: e.target.value })}
      />
      {style !== "custom" && (
        <button
          type="button"
          onClick={() => setLlmProfile({ style: "custom", custom: text })}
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

export function RemoteEditor() {
  const { t } = useTranslation();
  const draft = useStore(remoteSettings);
  const { base, model, key, temperature } = draft;
  const errorId = useId();
  const invalidBase = base !== "" && !chatEndpoint(base);
  const ready = useStore(llmRuntime.state, (state) => state.kind === "ready");
  return (
    <aside>
      <div data-fields="">
        <span>{copy(t, "llm.remotePreset")}</span>
        <SettingChoice
          name="remotePreset"
          label={copy(t, "llm.remotePreset")}
          value={draft.preset}
          format={(key) => copy(t, `llm.${key}`)}
          onChange={selectRemotePreset}
        />
        <span>
          {copy(t, "llm.baseUrl")}
          <HelpTip
            label={copy(t, "common.helpLabel", {
              label: copy(t, "llm.baseUrl"),
            })}
            text={copy(t, "llm.baseHelp")}
          />
        </span>
        <input
          aria-label={copy(t, "llm.baseUrl")}
          aria-invalid={invalidBase}
          aria-describedby={invalidBase ? errorId : undefined}
          readOnly={draft.preset !== "customApi"}
          type="url"
          value={base}
          placeholder="https://…/v1"
          onChange={(e) => updateRemote({ base: e.target.value })}
        />
        {invalidBase && (
          <small id={errorId} role="alert">
            {copy(t, "llm.invalidBase")}
          </small>
        )}
        <span>{copy(t, "llm.modelName")}</span>
        <input
          aria-label={copy(t, "llm.modelName")}
          value={model}
          onChange={(e) => updateRemote({ model: e.target.value })}
        />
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
          onChange={(e) => updateRemote({ key: e.target.value })}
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
          onChange={(effort) => updateRemote({ effort })}
        />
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
          onChange={(e) => updateRemote({ tokenLimit: e.target.value })}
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
          onChange={(e) => updateRemote({ temperature: e.target.value })}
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
        <button
          type="button"
          disabled={!key}
          onClick={() => updateRemote({ key: "" })}
        >
          {copy(t, "llm.clearKey")}
        </button>
        <button
          type="button"
          disabled={ready || !remoteConfig(draft)}
          onClick={() => void applyRemoteConfig()}
        >
          {copy(t, "llm.applyConfig")}
        </button>
      </footer>
    </aside>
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
  remote,
  llmTimeout,
}: ExactProps<
  ProfileProps &
    Pick<SettingsState, "llmTimeout"> & { ready: boolean; remote: boolean },
  P
>) {
  const { t } = useTranslation();
  const [selected, select] = useState<
    keyof typeof examples | "sample" | "custom"
  >("draw");
  const draft = useStore(remoteSettings);
  const config = remoteConfig(draft);
  const [sample, setSample] =
    useState<Awaited<ReturnType<typeof decisionSample>>>();
  const [result, show] = useState<ProbeResult>();
  const pending = useRef<AbortController | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const isSample = selected === "sample";
  const presets = { ...examples, sample, custom: undefined };
  const preset = presets[selected];
  const prompt = preset?.prompt ?? (isSample ? "" : llmProfile.testPrompt);
  const customSchema = isSample ? "" : llmProfile.testSchema;
  const schema = preset ? JSON.stringify(preset.schema, null, 2) : customSchema;
  const available = remote ? !!config : ready;
  useEffect(
    () =>
      remoteSettings.subscribe(() => {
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
        remote ? generate : llmRuntime.test,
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
              ? [copy(t, `llm.${error.kind}`), error.status].join(" ")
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
      <strong data-caption="">{copy(t, "llm.prompt")}</strong>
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
      <strong data-caption="">{copy(t, "llm.constraint")}</strong>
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
          {!busy && (remote || !ready) && (
            <small>
              {remote ? copy(t, "llm.remoteNotice") : copy(t, "llm.notReady")}
            </small>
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
              {remote ? copy(t, "llm.sendTest") : copy(t, "llm.run")}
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
              {remote &&
                ` · ${copy(t, "llm.tokens")} ${result.tokens ?? copy(t, "llm.unknownUsage")}`}
              {remote &&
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
