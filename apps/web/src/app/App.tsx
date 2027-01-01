import { MotionConfig } from "motion/react";
import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Reference } from "../features/reference/dialog";
import { ReferenceDialog } from "../features/reference/dialog/lazy";
import { LobbyLayout } from "../features/room/styles";
import { useRoomDraft } from "../features/room/useRoomDraft";
import { reportSettingFailure } from "../features/saves";
import { Summary } from "../features/saves/Summary";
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
import { Scenes } from "../shared/input/scene";
import { GlobalStyles } from "../shared/styles/global";
import { AppHeader } from "./AppHeader";
import { ErrorNotice } from "./ErrorNotice";
import { jumpToWork } from "./jumpToWork";
import { NavigationHints } from "./NavigationHints";
import { ScreenKeyboard } from "./ScreenKeyboard";
import { currentScene, type Page } from "./scene";
import { stage, viewport } from "./stage";
import { useDevices } from "./useDevices";
import { useMatchTransitions } from "./useMatchTransitions";
import { useViewport } from "./useViewport";

const Lan = lazy(() =>
  import("../pages/Lan/index").then(({ Lan }) => ({ default: Lan })),
);

export type Destination = Page | Reference | "lan" | "about" | "settings";
export function App({ initial }: { initial: Destination }) {
  const [destination, consume] = useState(initial);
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
  function newGame() {
    protect(() => setPage("lobby"));
  }
  const startNewGame = useEffectEvent(newGame);
  // 启动期间其它标签页可能写入存档，首次新建也要走覆盖保护。
  useLayoutEffect(() => {
    switch (destination) {
      case "home":
        return;
      case "lobby":
        startNewGame();
        break;
      case "records":
        setPage("records");
        break;
      case "lan":
        setLan("entry");
        break;
      case "rules":
      case "archives":
        setReference(destination);
        break;
      case "settings":
      case "about":
        break;
      default:
        return destination satisfies never;
    }
    consume("home");
  }, [destination, setLan]);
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
                initialDialog={
                  destination === "settings" || destination === "about"
                    ? destination
                    : undefined
                }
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
                  onStart={newGame}
                  auto={
                    auto && {
                      summary: <Summary snapshot={auto.snapshot} />,
                      resume: () => openEntry(auto),
                    }
                  }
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
