import { useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  Sampling,
  SamplingCapabilities,
} from "../../../application/ai/model";
import type { ExactProps } from "../../exactProps";
import { copy } from "../../i18n";
import type { ProfileProps } from "./ModelStyle";
import { SettingChoice } from "./SettingChoice";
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
