import { matchStore } from "../../application/match/store";
import { autoSave } from "../../application/saves";
import { bossUrl, type Settings } from "../../application/settings";

export function shortcutName(e: KeyboardEvent) {
  return [
    e.ctrlKey && "Ctrl",
    e.altKey && "Alt",
    e.metaKey && "Meta",
    e.shiftKey && "Shift",
    e.code.replace(/^(Key|Digit)/, ""),
  ]
    .filter(Boolean)
    .join("+");
}

export function jumpToWork(settings: Settings["bossKey"]) {
  const url = bossUrl(settings);
  if (!url) return;
  const match = matchStore.getState();
  if (match.game && !match.game.result && !match.playback && !match.error) {
    const snapshot = match.snapshot();
    if (snapshot && !autoSave(snapshot)) return;
  }
  // 覆盖顶层对话框，导航取消或从往返缓存恢复时重新显示游戏。
  const cover = document.createElement("dialog");
  cover.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;background:white;border:none;margin:0;padding:0";
  document.body.append(cover);
  cover.showModal();
  const restore = () => {
    cover.remove();
    window.clearTimeout(timeout);
    window.removeEventListener("pageshow", restore);
  };
  const timeout = window.setTimeout(restore, 10000);
  window.addEventListener("pageshow", restore);
  if (settings.replace) window.location.replace(url);
  else window.location.assign(url);
}
