import { createRoot } from "react-dom/client";
import { listenForInstall } from "../features/about/hooks";
import { App } from "./App";
import { trackMatches } from "./trackMatches";
import "./i18n";

import { sessionActions } from "../features/session";

function mount(element: HTMLElement) {
  const lifetime = new AbortController();
  listenForInstall(lifetime.signal);
  const root = createRoot(element);
  const ready = trackMatches(lifetime.signal);
  void ready.then((stop) => {
    if (lifetime.signal.aborted) return stop();
    lifetime.signal.addEventListener("abort", stop, { once: true });
    root.render(<App />);
  });
  return () => {
    lifetime.abort();
    root.unmount();
    sessionActions().leave();
  };
}
const root = document.getElementById("root");
if (!root) throw new Error("Missing game root");
const dispose = mount(root);
if (import.meta.hot) import.meta.hot.dispose(dispose);
