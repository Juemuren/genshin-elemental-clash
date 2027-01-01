import { css } from "@emotion/react";
import { MotionConfig } from "motion/react";
import { lazy, Suspense, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Reference } from "../features/reference/dialog";
import { ReferenceDialog } from "../features/reference/dialog/lazy";
import { LobbyLayout } from "../features/room/styles";
import { useRoomDraft } from "../features/room/useRoomDraft";
import { reportSettingFailure } from "../features/saves";
import { sessionActions, useSessionShell } from "../features/session";
import { LanMenu } from "../features/session/multiplayer/LanMenu";
import { useLanEntry } from "../features/session/multiplayer/useLanEntry";
import { useSettings } from "../features/settings/useSettings";
import { Lobby } from "../pages/Lobby";
import { MainMenu } from "../pages/MainMenu";
import { MatchScreen } from "../pages/Match";
import { CharacterSelection } from "../pages/Match/CharacterSelection";
import { PausePanel } from "../pages/Match/PausePanel";
import { Records } from "../pages/Records";
import { text } from "../shared/i18n/translator";
import { Controls } from "../shared/input/controls";
import { openMenuSelector, Scenes } from "../shared/input/scene";
import { GlobalStyles } from "../shared/styles/global";
import {
  rotatedDialogViewport,
  stageSize,
  stageTouchSize,
} from "../shared/styles/mixins";
import { AppHeader } from "./AppHeader";
import { ErrorNotice } from "./ErrorNotice";
import { jumpToWork } from "./jumpToWork";
import { NavigationHints } from "./NavigationHints";
import { ScreenKeyboard } from "./ScreenKeyboard";
import { currentScene, type Page } from "./scene";
import { useDevices } from "./useDevices";
import { useMatchTransitions } from "./useMatchTransitions";
import { useViewport } from "./useViewport";

const Lan = lazy(() =>
  import("../pages/Lan/index").then(({ Lan }) => ({ default: Lan })),
);

const viewport = css({
  position: "fixed",
  inset: 0,
  overflow: "clip",
  background:
    "radial-gradient(ellipse at center, var(--canvas-glow), var(--canvas-edge) 75%)",
});
const stage = css({
  [`&:has(${openMenuSelector}) [data-command-hints]`]: { visibility: "hidden" },
  "& [data-key-slot]": { display: "contents" },
  "& [data-moving=true]": { boxShadow: "inset 0 0 0 4px var(--accent)" },
  "& [data-nav-focus]:is(:focus,:disabled), &[data-navigating=true]:not(:has([data-nav-focus]:is(:focus,:disabled))) [data-cursor=true]":
    { outline: "3px solid #ffcf55 !important", outlineOffset: -3, zIndex: 4 },
  "&[data-navigating=true] [data-cursor=true] > button": { opacity: 1 },
  position: "absolute",
  top: "50%",
  left: "50%",
  height: 720,
  // 原生模态框和弹出层位于浏览器顶层，不随舞台的 transform 旋转。
  '&[data-rotated="true"]': {
    ...rotatedDialogViewport,
    "& dialog:modal, & :popover-open": {
      positionArea: "none",
      inset: "50% auto auto 50%",
      margin: 0,
      maxWidth: "none",
      transform: "translate(-50%, -50%) rotate(90deg)",
    },
  },
  background: "var(--canvas)",
  display: "grid",
  "--header-height": "46px",
  "@media (pointer: coarse)": {
    "--header-height": `max(${stageSize({ base: 46, limit: 58 })}, ${stageTouchSize})`,
  },
  gridTemplateRows: "var(--header-height) minmax(0, 1fr)",
  overflow: "clip",
});
export function App() {
  const { t, i18n } = useTranslation();
  useEffect(() => {
    document.title = text(t, "menu.name");
    document.documentElement.lang = i18n.resolvedLanguage ?? i18n.language;
  }, [t, i18n]);

  const { mode, selectMode, draft, enter, clear } = useRoomDraft();

  const [page, setPage] = useState<Page>("home");
  const [showUnreadable, setShowUnreadable] = useState(false);
  const settings = useSettings(reportSettingFailure, jumpToWork);
  const input = useDevices(settings);
  const hints = settings.hints === "auto" ? input.device : settings.hints;

  const viewportProps = useViewport(settings);
  const { game, leave, paused, setPaused, playback } = useSessionShell();
  const {
    lan,
    setLan,
    setLanDraft,
    requestExit,
    openMenu,
    menu: lanMenu,
  } = useLanEntry(game);
  const menu = lan ? openMenu : () => setPaused(true);
  const [help, setHelp] = useState(false);

  const scene = currentScene(page, !!draft, { game, playback });
  const [reference, setReference] = useState<Reference>();
  function leaveScene() {
    setHelp(false);
    clear();
    leave();
  }

  function goHome() {
    if (scene === "result") leaveScene();
    setPage("home");
  }
  const {
    openEntry,
    restart,
    watchResult,
    confirmation,
    protection,
    auto,
    protect,
  } = useMatchTransitions({
    scope: lan ?? scene,
    leaveScene,
    showRecords: () => setPage("records"),
    showLobby(mode) {
      setPage("lobby");
      selectMode(mode);
    },
  });
  const renderMatch = () => {
    if (game) {
      return (
        <MatchScreen
          game={game}
          key={scene === "playback" ? "replay" : "live"}
          help={help}
          closeHelp={() => setHelp(false)}
          autoSelectTarget={settings.autoSelectTarget}
        />
      );
    }
    if (scene === "selection" && draft) {
      return <CharacterSelection draft={draft} />;
    }
    return null;
  };
  const headerScene = () => {
    if (lan === "entry") {
      return "lanEntry";
    }
    if (lan) {
      return "lan";
    }
    return scene;
  };
  return (
    <Scenes.Provider value={input.scenes}>
      <Controls.Provider
        value={{
          ...settings,
          navigating: input.navigating,
          hints,
          menu,
          back: lan ? menu : leaveScene,
        }}
      >
        <MotionConfig reducedMotion="user">
          <GlobalStyles />
          <div css={viewport}>
            <main
              data-navigating={input.navigating}
              data-scene={headerScene()}
              css={stage}
              {...viewportProps}
            >
              {input.navigation && (hints !== "none" || input.navigating) && (
                <NavigationHints
                  router={input.navigation}
                  inlineOnly={settings.hints === "auto" && input.mouse}
                />
              )}
              {input.description &&
                createPortal(
                  <div
                    role="tooltip"
                    css={{
                      position: "absolute",
                      bottom: 12,
                      left: "50%",
                      transform: "translateX(-50%)",
                      zIndex: 100,
                      padding: 12,
                      borderRadius: 8,
                      background: "var(--panel)",
                      color: "var(--text)",
                      border: "1px solid var(--accent)",
                      pointerEvents: "none",
                    }}
                  >
                    {input.description.title}
                  </div>,
                  input.description.closest("dialog,main") ?? document.body,
                )}
              <AppHeader
                scene={headerScene()}
                settings={settings}
                paused={paused}
                protecting={!!protection}
                help={help}
                onHelp={() => setHelp(!help)}
                onReference={setReference}
                onRestart={restart}
                onWatch={watchResult}
                onHome={lan ? requestExit : goHome}
                onBack={leaveScene}
                onPause={() => {
                  setHelp(false);
                  setPaused(true);
                }}
              />
              {lan && (
                <Suspense fallback={null}>
                  <Lan
                    screen={lan}
                    change={setLan}
                    onDraftChange={setLanDraft}
                  />
                </Suspense>
              )}
              {lanMenu && <LanMenu {...lanMenu} />}
              {game && paused && (
                <PausePanel
                  mode={game.mode}
                  round={game.round}
                  snapshot={sessionActions().snapshot}
                  resume={() => setPaused(false)}
                  onSavedExit={() => {
                    leaveScene();
                    setPage("home");
                  }}
                  onAbandon={leaveScene}
                />
              )}
              {!lan && scene === "home" && !protection && (
                <MainMenu
                  onLan={() => setLan("entry")}
                  onStart={() => protect(() => setPage("lobby"))}
                  auto={auto?.snapshot}
                  resume={() => auto && openEntry(auto)}
                  records={() => {
                    setShowUnreadable(false);
                    setPage("records");
                  }}
                />
              )}
              {scene === "records" && !protection && (
                <Records
                  key={showUnreadable ? "unreadable" : "all"}
                  initialFilter={showUnreadable ? "unreadable" : "all"}
                  open={openEntry}
                />
              )}
              {confirmation}
              {protection}
              <ErrorNotice
                openUnreadable={
                  !lan &&
                  !protection &&
                  (scene === "home" || scene === "lobby" || scene === "records")
                    ? () => {
                        setShowUnreadable(true);
                        setPage("records");
                      }
                    : undefined
                }
              />
              <LobbyLayout hidden={scene !== "lobby"}>
                <Lobby
                  active={scene === "lobby"}
                  selected={mode}
                  select={selectMode}
                  enter={enter}
                />
              </LobbyLayout>
              {renderMatch()}
              <Suspense fallback={null}>
                {reference && (
                  <ReferenceDialog
                    key={reference}
                    reference={reference}
                    onClose={() => setReference(undefined)}
                  />
                )}
              </Suspense>
              {input.field && (
                <ScreenKeyboard field={input.field} close={input.close} />
              )}
            </main>
          </div>
        </MotionConfig>
      </Controls.Provider>
    </Scenes.Provider>
  );
}
