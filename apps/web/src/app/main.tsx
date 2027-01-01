import { createRoot } from "react-dom/client";
import { listenForInstall } from "../features/about/install";
import { isSaveKey } from "../features/saves/keys";
import { menuSettingKeys } from "../game/menuPreferences";
import "./i18n";
import { type MenuAction, Shell } from "./Shell";

function loadGame() {
  return import("./start");
}
function prepareGame() {
  void loadGame().catch(() => {});
}
function needsSession() {
  try {
    return (
      Object.keys(localStorage).some(isSaveKey) ||
      Object.values(menuSettingKeys).some(
        (key) => localStorage.getItem(key) !== null,
      )
    );
  } catch {
    return true;
  }
}

function mount(element: HTMLElement) {
  const lifetime = new AbortController();
  listenForInstall(lifetime.signal);
  const root = createRoot(element);
  let pending = false;
  function open(action?: MenuAction) {
    if (pending) return;
    pending = true;
    // 会话挂载会替换舞台。先恢复顶栏焦点，让原生弹窗关闭后能返回触发按钮。
    const focusId = document.activeElement?.id;
    const onReady: MenuAction = (menu) => {
      if (focusId)
        document.getElementById(focusId)?.focus({ preventScroll: true });
      action?.(menu);
    };
    void loadGame()
      .then(({ start }) => start(lifetime.signal, onReady))
      .then((app) => {
        if (app && !lifetime.signal.aborted) root.render(app);
      })
      .catch((error: unknown) => {
        pending = false;
        console.error(error);
      });
  }
  if (needsSession()) open();
  else root.render(<Shell run={open} prepare={prepareGame} />);
  return () => {
    lifetime.abort();
    root.unmount();
  };
}
const root = document.getElementById("root");
if (!root) throw new Error("Missing game root");
const dispose = mount(root);
if (import.meta.hot) import.meta.hot.dispose(dispose);
