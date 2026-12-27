export interface Generation {
  prompt: string;
  schema: object;
}

// 一次调用只处理一个独立请求。提供方负责协议、认证及会话隔离。
export interface TextModel {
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
  availability: () => Promise<Availability>;
  open: (
    signal: AbortSignal,
    progress: (fraction: number) => void,
  ) => Promise<TextModel>;
}
