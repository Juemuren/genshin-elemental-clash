import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Sampling, SamplingCapabilities } from "../../../game/ai/model";
import type { ExactProps } from "../../../shared/exactProps";
import { text } from "../../../shared/i18n/translator";
import type { ProfileProps } from "./ModelStyle";
import { SettingChoice } from "./SettingChoice";

const samplingLabels = {
  balanced: "app.settings.llm.balanced.option",
  creative: "app.settings.llm.creative.option",
  default: "app.settings.llm.default.option",
  "most-creative": "app.settings.llm.mostCreative.option",
  "most-predictable": "app.settings.llm.mostPredictable.option",
  predictable: "app.settings.llm.predictable.option",
  "slightly-creative": "app.settings.llm.slightlyCreative.option",
  "slightly-predictable": "app.settings.llm.slightlyPredictable.option",
} as const;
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
        <span data-caption="">
          {text(t, "app.settings.llm.sampling.label")}
        </span>
      )}
      {modes?.length ? (
        <SettingChoice
          name="sampling"
          label={text(t, "app.settings.llm.sampling.label")}
          value={
            current && "samplingMode" in current
              ? current.samplingMode
              : "default"
          }
          allowed={["default", ...modes]}
          format={(key) => text(t, samplingLabels[key])}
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
            {text(t, "app.settings.llm.temperature.label")}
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
            {text(t, "app.settings.llm.topK.label")}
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
          <button type="submit">
            {text(t, "app.settings.llm.apply.action")}
          </button>
        </form>
      )}
      {current && (
        <button type="button" onClick={() => apply()}>
          {text(t, "app.settings.llm.resetSampling.action")}
        </button>
      )}
    </>
  );
}
