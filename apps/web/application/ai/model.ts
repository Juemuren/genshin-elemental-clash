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
  // 浏览器复用 knowledge 和 history，服务端的附加指令放在 historyEnd 之后。
  context?: { knowledge: string; history: string; historyEnd: string };
}
export type Usage = {
  input?: number;
  cachedInput?: number;
  output?: number;
  thinking?: number;
  total?: number;
};
export interface GenerationObserver {
  usage: (value: Usage) => void;
  request?: (value: Generation) => void;
  response?: (text: string) => void;
}

// 工作台和基础模型保持独立请求。能预加载的提供方为每局每个座位创建专属副本。
export interface TextModel {
  forSeat?: () => TextModel;
  name?: string;
  sampling?: SamplingCapabilities;
  fits?: (
    request: Generation,
    signal: AbortSignal,
  ) => Promise<boolean | undefined>;
  generate: (
    request: Generation,
    signal: AbortSignal,
    observer?: GenerationObserver,
  ) => Promise<string>;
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
