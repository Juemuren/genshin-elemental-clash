import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  Sampling,
  SamplingCapabilities,
} from "../../../application/ai/model";
import { examples, styles } from "../../../application/ai/presets";
import { runProbe } from "../../../application/ai/probe";
import { advanced } from "../../../application/ai/runtime";
import type { ExactProps } from "../../exactProps";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { SettingChoice } from "./SettingChoice";

type ProfileProps = Pick<SettingsState, "botProfile" | "setBotProfile">;

export function PlayStyle<P>({
  botProfile,
  setBotProfile,
}: ExactProps<ProfileProps, P>) {
  const { t } = useTranslation();
  const { style, custom } = botProfile;
  const text = style === "custom" ? custom : styles[style];
  return (
    <>
      <span>{copy(t, "ai.personality")}</span>
      <SettingChoice
        name="style"
        label={copy(t, "ai.personality")}
        value={style}
        format={(key) => copy(t, `ai.${key}`)}
        onChange={(style) => setBotProfile({ style })}
      />
      <span>{copy(t, "ai.personaPrompt")}</span>
      <textarea
        rows={8}
        aria-label={copy(t, "ai.personaPrompt")}
        value={text}
        readOnly={style !== "custom"}
        placeholder={copy(t, "ai.personaPlaceholder")}
        onChange={(e) => setBotProfile({ custom: e.target.value })}
      />
      {style !== "custom" && (
        <button
          type="button"
          onClick={() => setBotProfile({ style: "custom", custom: text })}
        >
          {copy(t, "ai.editCopy")}
        </button>
      )}
    </>
  );
}

export function SamplingEditor<P>({
  botProfile,
  setBotProfile,
  capabilities,
}: ExactProps<ProfileProps & { capabilities?: SamplingCapabilities }, P>) {
  const { t } = useTranslation();
  const current = botProfile.sampling;
  const { limits, modes } = capabilities ?? {};
  const numeric = current && "temperature" in current ? current : undefined;
  const [temperature, setTemperature] = useState(
    String(numeric?.temperature ?? limits?.defaultTemperature ?? 0),
  );
  const [topK, setTopK] = useState(
    String(numeric?.topK ?? limits?.defaultTopK ?? 1),
  );
  function apply(sampling?: Sampling) {
    setBotProfile({ sampling });
  }
  return (
    <>
      <span>{copy(t, "ai.sampling")}</span>
      {modes?.length ? (
        <SettingChoice
          name="sampling"
          label={copy(t, "ai.sampling")}
          value={
            current && "samplingMode" in current
              ? current.samplingMode
              : "default"
          }
          allowed={["default", ...modes]}
          format={(key) => copy(t, `ai.${key}`)}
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
            {copy(t, "ai.temperature")}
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
            {copy(t, "ai.topK")}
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
          <button type="submit">{copy(t, "ai.apply")}</button>
        </form>
      )}
      {!modes?.length && !limits && (
        <small>{copy(t, "ai.providerDefault")}</small>
      )}
      {current && (
        <button type="button" onClick={() => apply()}>
          {copy(t, "ai.resetSampling")}
        </button>
      )}
    </>
  );
}

type ProbeResult =
  | Awaited<ReturnType<typeof runProbe>>
  | { kind: "probeFailed"; detail: string };
export function Probe<P>({
  botProfile,
  setBotProfile,
  ready,
}: ExactProps<ProfileProps & { ready: boolean }, P>) {
  const { t } = useTranslation();
  const [selected, select] = useState<keyof typeof examples | "custom">("draw");
  const [result, show] = useState<ProbeResult>();
  const pending = useRef<AbortController | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const preset = selected === "custom" ? undefined : examples[selected];
  const prompt = preset?.prompt ?? botProfile.testPrompt;
  const schema = preset
    ? JSON.stringify(preset.schema, null, 2)
    : botProfile.testSchema;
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
      const value = await runProbe(advanced.test, prompt, schema, task.signal);
      if (!task.signal.aborted) show(value);
    } catch (error) {
      if (!task.signal.aborted)
        show({ kind: "probeFailed", detail: String(error) });
    } finally {
      if (!task.signal.aborted && pending.current === task) {
        pending.current = undefined;
        setBusy(false);
      }
    }
  }
  return (
    <>
      <SettingChoice
        name="example"
        label={copy(t, "ai.example")}
        disabled={busy}
        value={selected}
        format={(key) => copy(t, `ai.${key}`)}
        onChange={(key) => {
          select(key);
          show(undefined);
        }}
      />
      <span>{copy(t, "ai.prompt")}</span>
      <textarea
        aria-label={copy(t, "ai.prompt")}
        rows={4}
        value={prompt}
        readOnly={!!preset || busy}
        onChange={(e) => {
          show(undefined);
          setBotProfile({ testPrompt: e.target.value });
        }}
      />
      <span>{copy(t, "ai.constraint")}</span>
      <textarea
        aria-label={copy(t, "ai.constraint")}
        rows={5}
        spellCheck={false}
        value={schema}
        placeholder={copy(t, "ai.optional")}
        readOnly={!!preset || busy}
        onChange={(e) => {
          show(undefined);
          setBotProfile({ testSchema: e.target.value });
        }}
      />
      <footer>
        {preset && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBotProfile({ testPrompt: prompt, testSchema: schema });
              select("custom");
              show(undefined);
            }}
          >
            {copy(t, "ai.editCopy")}
          </button>
        )}
        {busy ? (
          <button type="button" onClick={cancel}>
            {copy(t, "common.cancel")}
          </button>
        ) : (
          <button
            type="button"
            disabled={!ready || !prompt.trim()}
            onClick={run}
          >
            {copy(t, "ai.run")}
          </button>
        )}
      </footer>
      {!ready && <small>{copy(t, "ai.notReady")}</small>}
      {busy && <strong>{copy(t, "ai.running")}</strong>}
      {result && (
        <article aria-live="polite">
          <strong>
            {copy(t, `ai.${result.kind}`)}
            {"ms" in result && ` · ${result.ms} ms`}
          </strong>
          {"detail" in result && result.detail && <pre>{result.detail}</pre>}
          {"text" in result && (
            <pre>{result.text || copy(t, "ai.emptyResponse")}</pre>
          )}
        </article>
      )}
    </>
  );
}
