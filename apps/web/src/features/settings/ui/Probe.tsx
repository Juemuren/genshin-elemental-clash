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
import type { ExactProps } from "../../../shared/exactProps";
import { text } from "../../../shared/i18n/translator";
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
            aria-label={`${text(t, "app.settings.llm.expand.action")} ${label}`}
            disabled={!value.trim()}
            onClick={() => preview.current?.showModal()}
          >
            {text(t, "app.settings.llm.expand.action")}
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
            label={text(t, "shared.close.action")}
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
    ? text(t, "app.settings.llm.battleSample.label")
    : text(t, "app.settings.llm.simulated.label");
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
                  text(
                    t,
                    draft.local && error.kind === "networkError"
                      ? "app.settings.llm.localNetwork.error"
                      : `app.settings.llm.${error.kind}.error`,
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
          {text(t, "app.settings.llm.example.label")}
          <HelpTip
            label={text(t, "shared.help.accessibleName", {
              label: text(t, "app.settings.llm.example.label"),
            })}
            text={text(t, "app.settings.llm.sampleHelp.hint")}
          />
        </span>
        <SettingChoice
          name="example"
          label={text(t, "app.settings.llm.example.label")}
          disabled={busy}
          value={selected}
          format={(key) => text(t, `app.settings.llm.${key}.option`)}
          onChange={(key) => {
            select(key);
            show(undefined);
          }}
        />
      </div>
      <ProbeCaption
        label={text(t, "app.settings.llm.prompt.label")}
        value={prompt}
        source={
          selected === "custom"
            ? text(t, "app.settings.llm.custom.option")
            : presetSource
        }
      />
      <textarea
        aria-label={text(t, "app.settings.llm.prompt.label")}
        rows={6}
        value={prompt}
        readOnly={selected !== "custom" || busy}
        onChange={(e) => {
          show(undefined);
          setLlmProfile({ testPrompt: e.target.value });
        }}
      />
      <ProbeCaption
        label={text(t, "app.settings.llm.constraint.label")}
        value={schema}
      />
      <textarea
        aria-label={text(t, "app.settings.llm.constraint.label")}
        rows={7}
        spellCheck={false}
        value={schema}
        placeholder={text(t, "app.settings.llm.optional.label")}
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
            {text(t, "app.settings.llm.editCopy.action")}
          </button>
        )}
        <div css={{ display: "flex", alignItems: "center", gap: spacing.sm }}>
          {busy && (
            <strong>{text(t, "app.settings.llm.running.status")}</strong>
          )}
          {!busy && service && !draft.local && (
            <small>{text(t, "app.settings.llm.remoteNotice.hint")}</small>
          )}
          {!busy && !service && !ready && (
            <small>{text(t, "app.settings.llm.notReady.label")}</small>
          )}
          {busy ? (
            <button type="button" onClick={cancel}>
              {text(t, "shared.cancel.action")}
            </button>
          ) : (
            <button
              type="button"
              disabled={!available || !prompt.trim()}
              onClick={run}
            >
              {text(t, "app.settings.llm.run.action")}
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
            {text(t, `app.settings.llm.${result.kind}.status`)}
            {result.legal !== undefined &&
              ` · ${result.legal ? text(t, "app.settings.llm.legal.status") : text(t, "app.settings.llm.illegal.status")}`}
          </strong>
          {"ms" in result && (
            <small>
              {text(t, "app.settings.llm.elapsed.label", { ms: result.ms })}
              {service &&
                ` · ${text(t, "app.settings.llm.tokens.label")} ${result.tokens ?? text(t, "app.settings.llm.unknownUsage.status")}`}
              {service &&
                result.reasoningTokens !== undefined &&
                text(t, "app.settings.llm.reasoningTokens.label", {
                  count: result.reasoningTokens,
                })}
            </small>
          )}
          {"detail" in result && result.detail && <pre>{result.detail}</pre>}
          {"text" in result && (
            <pre>
              {result.text || text(t, "app.settings.llm.emptyResponse.status")}
            </pre>
          )}
        </div>
      )}
    </>
  );
}
