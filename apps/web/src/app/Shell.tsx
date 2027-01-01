import { MotionConfig } from "motion/react";
import type { ComponentProps, ReactNode } from "react";
import type { Reference } from "../features/reference/dialog";
import { defaultViewport } from "../game/menuPreferences";
import { MainMenu } from "../pages/MainMenu";
import { GlobalStyles } from "../shared/styles/global";
import { AppHeader, type SessionHeader } from "./AppHeader";
import { stage, viewport } from "./stage";
import { useViewport } from "./useViewport";

export interface MenuActions {
  start: () => void;
  records: () => void;
  lan: () => void;
  reference: (item: Reference) => void;
  about: () => void;
  settings: () => void;
}
export type MenuAction = (menu: MenuActions) => void;

interface ShellProps {
  run: (action: MenuAction) => void;
  prepare?: () => void;
  session?: SessionHeader;
  display?: Parameters<typeof useViewport>[0];
  navigating?: boolean;
  auto?: ComponentProps<typeof MainMenu>["auto"];
  children?: ReactNode;
}
export function Shell({
  run,
  prepare,
  session,
  display = defaultViewport,
  navigating = false,
  auto,
  children,
}: ShellProps) {
  const layout = useViewport(display);
  const scene = session?.scene ?? "home";
  function warmup(event: React.SyntheticEvent) {
    if (event.target instanceof Element && event.target.closest("button"))
      prepare?.();
  }
  return (
    <MotionConfig reducedMotion="user">
      <GlobalStyles />
      <div css={viewport}>
        <main
          css={stage}
          data-navigating={navigating}
          data-scene={scene}
          {...layout}
          onPointerOver={prepare && warmup}
          onFocus={prepare && warmup}
        >
          <AppHeader
            session={session}
            onReference={(item) => run((menu) => menu.reference(item))}
            onSettings={() => run((menu) => menu.settings())}
            onAbout={() => run((menu) => menu.about())}
          />
          {scene === "home" && !session?.protecting && (
            <MainMenu
              auto={auto}
              onStart={() => run((menu) => menu.start())}
              onLan={() => run((menu) => menu.lan())}
              records={() => run((menu) => menu.records())}
            />
          )}
          {children}
        </main>
      </div>
    </MotionConfig>
  );
}
