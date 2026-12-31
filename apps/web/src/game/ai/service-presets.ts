import { workbenchChoices } from "../preferences";
export type Effort = (typeof workbenchChoices.effort.values)[number];
export type ServicePreset = {
  source: "local" | "remote" | "custom";
  base: string;
  model: string;
  jsonMode: boolean;
  efforts: readonly Effort[];
  limitField: "max_tokens" | "max_completion_tokens";
};
export type PresetId = (typeof workbenchChoices.servicePreset.values)[number];
export const servicePresets = {
  deepseek: {
    source: "remote",
    base: "https://api.deepseek.com",
    model: "deepseek-flash",
    jsonMode: true,
    efforts: ["default", "disabled", "low", "high", "max"],
    limitField: "max_tokens",
  },
  openai: {
    source: "remote",
    base: "https://api.openai.com/v1",
    model: "gpt-5.4-mini",
    jsonMode: false,
    efforts: ["default", "disabled", "low", "medium", "high", "xhigh"],
    limitField: "max_completion_tokens",
  },
  ollama: {
    source: "local",
    base: "http://127.0.0.1:11434/v1",
    model: "",
    jsonMode: false,
    efforts: ["default"],
    limitField: "max_tokens",
  },
  customApi: {
    source: "custom",
    base: "",
    model: "",
    jsonMode: false,
    efforts: ["default", "disabled", "low", "medium", "high"],
    limitField: "max_tokens",
  },
} satisfies Record<PresetId, ServicePreset>;

export const defaultLocalPreset = "ollama" satisfies PresetId;

export function availablePresets(local: boolean) {
  const source = local ? "local" : "remote";
  return workbenchChoices.servicePreset.values.filter(
    (id) =>
      servicePresets[id].source === "custom" ||
      servicePresets[id].source === source,
  );
}

export function generationParameters(
  preset: Pick<ServicePreset, "efforts" | "limitField">,
  effort: Effort,
  temperature: string,
  tokenLimit: string,
) {
  if (
    !preset.efforts.includes(effort) ||
    (tokenLimit !== "" &&
      (!Number.isSafeInteger(Number(tokenLimit)) || Number(tokenLimit) < 1)) ||
    !(Number(temperature) >= 0 && Number(temperature) <= 2)
  )
    return;
  const reasoning = effort === "disabled" ? "none" : effort;
  return {
    effort: reasoning === "default" ? undefined : reasoning,
    limit: tokenLimit
      ? { field: preset.limitField, value: Number(tokenLimit) }
      : undefined,
    temperature: temperature ? Number(temperature) : undefined,
  };
}
