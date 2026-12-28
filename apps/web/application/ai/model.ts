import { z } from "zod";

export const samplingModes = [
  "most-predictable",
  "predictable",
  "slightly-predictable",
  "balanced",
  "slightly-creative",
  "creative",
  "most-creative",
] as const;
export const samplingSchema = z.union([
  z.object({ samplingMode: z.enum(samplingModes) }),
  z.object({ temperature: z.number().nonnegative(), topK: z.int().positive() }),
]);
export type Sampling = z.infer<typeof samplingSchema>;
export interface SamplingLimits {
  defaultTopK: number;
  maxTopK: number;
  defaultTemperature: number;
  maxTemperature: number;
}
export interface SamplingCapabilities {
  modes?: readonly (typeof samplingModes)[number][];
  limits?: SamplingLimits;
}

export interface Generation {
  prompt: string;
  schema?: object;
}

// 一次调用只处理一个独立请求。提供方负责协议、认证及会话隔离。
export interface TextModel {
  sampling?: SamplingCapabilities;
  fits?: (
    request: Generation,
    signal: AbortSignal,
  ) => Promise<boolean | undefined>;
  generate: (request: Generation, signal: AbortSignal) => Promise<string>;
  close: () => void;
}

export type Availability =
  | "available"
  | "downloadable"
  | "downloading"
  | "insecure"
  | "missingApi"
  | "unavailable";
export interface ModelProvider {
  availability: (sampling?: Sampling) => Promise<Availability>;
  open: (
    signal: AbortSignal,
    progress: (fraction: number) => void,
    sampling?: Sampling,
  ) => Promise<TextModel>;
}
