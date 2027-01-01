import type { SceneState } from "../features/session";
export type Page = "home" | "lobby" | "records";
export type Scene = Page | "selection" | "match" | "result" | "playback";

// 回放帧也可能已结算，普通对局开始后选角草稿仍可能存在。
export function currentScene(
  page: Page,
  selecting: boolean,
  { game, playback }: SceneState,
): Scene {
  if (playback) return "playback";
  if (game) return game.result ? "result" : "match";
  return selecting ? "selection" : page;
}
