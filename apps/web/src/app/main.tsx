import { MotionConfig } from "motion/react";
import { createRoot } from "react-dom/client";
import { listenForInstall } from "../features/about/install";
import { AboutTrigger } from "../features/about/Trigger";
import { SettingsTrigger } from "../features/settings/ui/Trigger";
import { defaultViewport } from "../game/ratios";
import { MainMenu } from "../pages/MainMenu";
import { GlobalStyles } from "../shared/styles/global";
import type { Destination } from "./App";
import { References } from "./AppHeader/References";
import { header, topActions } from "./AppHeader/styles";
import "./i18n";
import { stage, viewport } from "./stage";
import { useViewport } from "./useViewport";

function loadGame() {
  return import("./start");
}

function prepareGame(event: React.SyntheticEvent) {
  if (event.target instanceof Element && event.target.closest("button")) {
    // 预加载失败时，点击仍会重试。
    void loadGame().catch(() => {});
  }
}

function FirstVisit({ open }: { open: (destination: Destination) => void }) {
  const layout = useViewport(defaultViewport);
  return (
    <MotionConfig reducedMotion="user">
      <GlobalStyles />
      <div css={viewport}>
        <main
          onPointerOver={prepareGame}
          onFocus={prepareGame}
          css={stage}
          data-scene="home"
          data-navigating={false}
          {...layout}
        >
          <header css={header} data-region="header" data-home={true}>
            <div css={topActions}>
              <References onReference={open} />
              <SettingsTrigger open={() => open("settings")} />
              <AboutTrigger open={() => open("about")} />
            </div>
          </header>
          <MainMenu
            onLan={() => open("lan")}
            onStart={() => open("lobby")}
            records={() => open("records")}
          />
        </main>
      </div>
    </MotionConfig>
  );
}

function firstVisit() {
  try {
    return localStorage.length === 0;
  } catch {
    return false;
  }
}

function mount(element: HTMLElement) {
  const lifetime = new AbortController();
  listenForInstall(lifetime.signal);
  const root = createRoot(element);
  let pending = false;
  function open(destination: Destination) {
    if (pending) return;
    pending = true;
    void loadGame()
      .then(({ start }) => start(lifetime.signal, destination))
      .then((app) => {
        if (app && !lifetime.signal.aborted) root.render(app);
      })
      .catch((error: unknown) => {
        pending = false;
        console.error(error);
      });
  }
  if (firstVisit()) root.render(<FirstVisit open={open} />);
  else open("home");
  return () => {
    lifetime.abort();
    root.unmount();
  };
}
const root = document.getElementById("root");
if (!root) throw new Error("Missing game root");
const dispose = mount(root);
if (import.meta.hot) import.meta.hot.dispose(dispose);
