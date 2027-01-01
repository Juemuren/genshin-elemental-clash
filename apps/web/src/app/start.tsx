import { sessionActions } from "../features/session";
import { zhCN } from "../game/messages/locales/zh-CN";
import { fixed } from "../locales/resources";
import { App } from "./App";
import { i18n } from "./i18n";
import type { MenuAction } from "./Shell";
import { trackMatches } from "./trackMatches";

i18n.addResourceBundle("zh-CN", "translation", { ...zhCN, ...fixed });
export async function start(signal: AbortSignal, onReady?: MenuAction) {
  const stop = await trackMatches(signal);
  if (signal.aborted) {
    stop();
    return;
  }
  signal.addEventListener(
    "abort",
    () => {
      stop();
      sessionActions().leave();
    },
    { once: true },
  );
  return <App onReady={onReady} />;
}
