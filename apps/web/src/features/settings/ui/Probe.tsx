import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { ChatFailure, chatCompletion } from "../../../game/ai/chat-completions";
import {
  llmRuntime,
  serviceConfig,
  serviceSettings,
} from "../../../game/ai/llm-runtime";
import { examples } from "../../../game/ai/presets";
import { runProbe } from "../../../game/ai/probe";
import { decisionSample } from "../../../game/ai/sample";
import { copy } from "../../../game/messages";
import type { ExactProps } from "../../../shared/exactProps";
import { spacing } from "../../../shared/styles/tokens";
import { Button, CloseButton } from "../../../shared/ui/Button";
import { HelpTip } from "../../../shared/ui/HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../../../shared/ui/Panel";
import type { SettingsState } from "../useSettings";
import type { ProfileProps } from "./ModelStyle";
import { SettingChoice } from "./SettingChoice";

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
            aria-label={`${copy(t, "settings.llm.expand")} ${label}`}
            disabled={!value.trim()}
            onClick={() => preview.current?.showModal()}
          >
            {copy(t, "settings.llm.expand")}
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
    ? copy(t, "settings.llm.battleSample")
    : copy(t, "settings.llm.simulated");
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
                      ? "settings.llm.localNetwork"
                      : `settings.llm.${error.kind}`,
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
          {copy(t, "settings.llm.example")}
          <HelpTip
            label={copy(t, "common.helpLabel", {
              label: copy(t, "settings.llm.example"),
            })}
            text={copy(t, "settings.llm.sampleHelp")}
          />
        </span>
        <SettingChoice
          name="example"
          label={copy(t, "settings.llm.example")}
          disabled={busy}
          value={selected}
          format={(key) => copy(t, `settings.llm.${key}`)}
          onChange={(key) => {
            select(key);
            show(undefined);
          }}
        />
      </div>
      <ProbeCaption
        label={copy(t, "settings.llm.prompt")}
        value={prompt}
        source={
          selected === "custom" ? copy(t, "settings.llm.custom") : presetSource
        }
      />
      <textarea
        aria-label={copy(t, "settings.llm.prompt")}
        rows={6}
        value={prompt}
        readOnly={selected !== "custom" || busy}
        onChange={(e) => {
          show(undefined);
          setLlmProfile({ testPrompt: e.target.value });
        }}
      />
      <ProbeCaption label={copy(t, "settings.llm.constraint")} value={schema} />
      <textarea
        aria-label={copy(t, "settings.llm.constraint")}
        rows={7}
        spellCheck={false}
        value={schema}
        placeholder={copy(t, "settings.llm.optional")}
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
            {copy(t, "settings.llm.editCopy")}
          </button>
        )}
        <div css={{ display: "flex", alignItems: "center", gap: spacing.sm }}>
          {busy && <strong>{copy(t, "settings.llm.running")}</strong>}
          {!busy && service && !draft.local && (
            <small>{copy(t, "settings.llm.remoteNotice")}</small>
          )}
          {!busy && !service && !ready && (
            <small>{copy(t, "settings.llm.notReady")}</small>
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
              {copy(t, "settings.llm.run")}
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
            {copy(t, `settings.llm.${result.kind}`)}
            {result.legal !== undefined &&
              ` · ${result.legal ? copy(t, "settings.llm.legal") : copy(t, "settings.llm.illegal")}`}
          </strong>
          {"ms" in result && (
            <small>
              {copy(t, "settings.llm.elapsed", { ms: result.ms })}
              {service &&
                ` · ${copy(t, "settings.llm.tokens")} ${result.tokens ?? copy(t, "settings.llm.unknownUsage")}`}
              {service &&
                result.reasoningTokens !== undefined &&
                copy(t, "settings.llm.reasoningTokens", {
                  count: result.reasoningTokens,
                })}
            </small>
          )}
          {"detail" in result && result.detail && <pre>{result.detail}</pre>}
          {"text" in result && (
            <pre>{result.text || copy(t, "settings.llm.emptyResponse")}</pre>
          )}
        </div>
      )}
    </>
  );
}
