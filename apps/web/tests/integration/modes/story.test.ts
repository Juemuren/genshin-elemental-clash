import { modeTemplates } from "@gec/data/modes";
import { stories } from "@gec/data/stories";
import { fighterAt, requireAt } from "@gec/engine/types";
import * as Effect from "effect/Effect";
import { expect, it, vi } from "vitest";
import { trackMatches } from "../../../src/app/trackMatches";
import { decodeSave, useSaves } from "../../../src/features/saves/index";
import { matchStore } from "../../../src/features/session/store";
import { createMatch } from "../../../src/game/execution/session";
import { readProgress, storyConfig } from "../../../src/game/story";
import { liveApp } from "../../../src/shared/runtime/services";
import { runTask } from "../../../src/shared/runtime/tasks";

async function open(index = 0) {
  const { mode, setup, seed } = storyConfig(
    "故事模式",
    requireAt(stories, index, "关卡"),
  );
  const match = createMatch(mode, setup);
  const { state } = await match.start(seed);
  expect((await match.start(seed + 1)).state).toEqual(state);
  const drawn = await match.dispatch(state, { kind: "draw", count: 0 });
  expect(drawn.ok).toBe(true);
  return { match, state: drawn.state };
}
it("counts the lethal reaction before checking the objective", async () => {
  const { match, state } = await open();
  const result = await match.dispatch(state, {
    kind: "play",
    card: requireAt(fighterAt(state.fighters, 0).hand, 0, "关卡手牌").id,
    target: 1,
  });
  expect(result.state.reactions).toEqual({ 融化反应: 1 });
  expect(result.state.result).toBe("victory");
});
it("rejects a kill without the required reaction", async () => {
  const { match, state } = await open();
  fighterAt(state.fighters, 1).hp = 1;
  const result = await match.dispatch(state, {
    kind: "play",
    card: requireAt(fighterAt(state.fighters, 0).hand, 1, "关卡手牌").id,
    target: 1,
  });
  expect(result.state.result).toBe("defeat");
});
it("ends at the boundary before the next round", async () => {
  const { match, state } = await open(1);
  const result = await match.dispatch(state, { kind: "end" });
  expect(result.state.result).toBe("defeat");
  expect(result.state.round).toBe(1);
});

it("persists completed levels separately and replays a two-card victory", async () => {
  const template = modeTemplates.get("故事模式");
  if (!template) throw new Error("缺少关卡模式");
  const mode = "测试关卡模式";
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
  });
  const stop = await trackMatches();
  const store = matchStore.getState;
  modeTemplates.set(mode, { ...template, 名称: mode });
  try {
    for (const level of stories.slice(0, 2)) {
      await store().start(storyConfig(mode, level));
      await store().submit({ kind: "draw", count: 0 });
      for (const card of store().snapshot()?.state.fighters[0]?.hand ?? []) {
        await store().submit({ kind: "play", card: card.id, target: 1 });
        if (store().game?.result) break;
      }
      const snapshot = store().snapshot();
      expect(snapshot?.record.config.mode).toBe(mode);
      expect(snapshot?.state.result).toBe("victory");
      expect(await decodeSave(JSON.stringify(snapshot))).toEqual(snapshot);
      expect(useSaves.getState().completed).toContain(level.编号);
      store().leave();
    }
    expect(await runTask(Effect.provide(readProgress, liveApp))).toEqual([
      "1-1",
      "1-2",
    ]);
  } finally {
    modeTemplates.delete(mode);
    stop();
    store().leave();
    vi.unstubAllGlobals();
  }
});
