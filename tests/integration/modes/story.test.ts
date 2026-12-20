import * as Effect from "effect/Effect";
import { expect, it, vi } from "vitest";
import { useMatch } from "../../../apps/web/application/match";
import {
  decodeSave,
  trackMatches,
  useSaves,
} from "../../../apps/web/application/saves";
import { createMatch } from "../../../apps/web/application/session";
import { readProgress, storyConfig } from "../../../apps/web/application/story";
import { liveApp } from "../../../apps/web/infrastructure/services";
import { runTask } from "../../../apps/web/infrastructure/tasks";
import { stories } from "../../../packages/data/stories";

async function open(index = 0) {
  const { mode, setup, seed } = storyConfig(stories[index]);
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
    card: state.fighters[0].hand[0].id,
    target: 1,
  });
  expect(result.state.reactions).toEqual({ 融化反应: 1 });
  expect(result.state.result).toBe("victory");
});
it("rejects a kill without the required reaction", async () => {
  const { match, state } = await open();
  state.fighters[1].hp = 1;
  const result = await match.dispatch(state, {
    kind: "play",
    card: state.fighters[0].hand[1].id,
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
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
  });
  const stop = await trackMatches();
  const store = useMatch.getState;
  try {
    for (const level of stories.slice(0, 2)) {
      await store().start(storyConfig(level));
      await store().submit({ kind: "draw", count: 0 });
      for (const card of store().snapshot()?.state.fighters[0].hand ?? []) {
        await store().submit({ kind: "play", card: card.id, target: 1 });
        if (store().game?.result) break;
      }
      const snapshot = store().snapshot();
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
    stop();
    store().leave();
    vi.unstubAllGlobals();
  }
});
