import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { About } from "../features/about";
import type { Reference } from "../features/reference/dialog";
import { ReferenceDialog } from "../features/reference/dialog/lazy";
import { LobbyLayout } from "../features/room/styles";
import { useRoomDraft } from "../features/room/useRoomDraft";
import { reportSettingFailure } from "../features/saves";
import { Summary } from "../features/saves/Summary";
import {
  sessionActions,
  useSessionBusy,
  useSessionShell,
} from "../features/session";
import { LanMenu } from "../features/session/multiplayer/LanMenu";
import { useLanEntry } from "../features/session/multiplayer/useLanEntry";
import { Playback } from "../features/session/replay/Playback";
import { Settings } from "../features/settings/ui";
import { useSettings } from "../features/settings/useSettings";
import { Lobby } from "../pages/Lobby";
import { MatchScreen } from "../pages/Match";
import { CharacterSelection } from "../pages/Match/CharacterSelection";
import { PausePanel } from "../pages/Match/PausePanel";
import { Records } from "../pages/Records";
import { text } from "../shared/i18n/translator";
import { Controls } from "../shared/input/controls";
import { Scenes } from "../shared/input/scene";
import { ErrorNotice } from "./ErrorNotice";
import { jumpToWork } from "./jumpToWork";
import { NavigationHints } from "./NavigationHints";
import { ScreenKeyboard } from "./ScreenKeyboard";
import { type MenuAction, type MenuActions, Shell } from "./Shell";
import { currentScene, type Page } from "./scene";
import { useDevices } from "./useDevices";
import { useMatchTransitions } from "./useMatchTransitions";

const Lan = lazy(() =>
  import("../pages/Lan/index").then(({ Lan }) => ({ default: Lan })),
);

export function App({ onReady }: { onReady?: MenuAction }) {
  const about = useRef<HTMLDialogElement>(null);
  const preferences = useRef<HTMLDialogElement>(null);
  const busy = useSessionBusy();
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

  const actions: MenuActions = {
    start: () => protect(() => setPage("lobby")),
    lan: () => setLan("entry"),
    records() {
      setShowUnreadable(false);
      setPage("records");
    },
    reference: setReference,
    settings: () => preferences.current?.showModal(),
    about: () => about.current?.showModal(),
  };
  // 存档和弹窗就绪后，首个操作也经过正常的会话保护。
  const ready = useEffectEvent(() => onReady?.(actions));
  useLayoutEffect(() => {
    ready();
  }, []);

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
        <Shell
          run={(action) => action(actions)}
          navigating={input.navigating}
          display={settings}
          auto={
            auto && {
              summary: <Summary snapshot={auto.snapshot} />,
              resume: () => openEntry(auto),
            }
          }
          session={{
            scene: headerScene(),
            busy,
            playback: <Playback />,
            paused,
            protecting: !!protection,
            help,
            onHelp: () => setHelp(!help),
            onRestart: restart,
            onWatch: watchResult,
            onHome: lan ? requestExit : goHome,
            onBack: leaveScene,
            onPause() {
              setHelp(false);
              setPaused(true);
            },
          }}
        >
          <Settings {...settings} dialog={preferences} />
          {headerScene() === "home" && <About dialog={about} />}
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
          {lan && (
            <Suspense fallback={null}>
              <Lan screen={lan} change={setLan} onDraftChange={setLanDraft} />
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
        </Shell>
      </Controls.Provider>
    </Scenes.Provider>
  );
}
