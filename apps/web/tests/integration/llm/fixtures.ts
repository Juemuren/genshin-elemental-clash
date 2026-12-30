import { onTestFinished, vi } from "vitest";
import type { TextModel } from "../../../src/application/ai/model";
import { createExecution } from "../../../src/application/match/execution";

export function captureLlmInfo() {
  const info = console.info;
  const log = vi.spyOn(console, "info").mockImplementation((...args) => {
    if (!String(args[0]).startsWith("[LLM] ")) info(...args);
  });
  onTestFinished(() => log.mockRestore());
  return log;
}

export const setup = {
  座位: [
    { character: "琴", local: true },
    { character: "迪卢克", local: false },
  ],
};

export async function draw() {
  const match = createExecution("单挑模式", setup);
  const { state } = await match.engine.start(42);
  const request = match.request(state, 0);
  if (!request) throw new Error("应当等待摸牌");
  return request;
}

export function model(generate: TextModel["generate"]) {
  return { generate, close: vi.fn() };
}

export const valid = '{"kind":"draw","count":1}';
