import { css } from "@emotion/react";
import { MotionConfig } from "motion/react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Reference } from "../features/reference/dialog";
import { ReferenceDialog } from "../features/reference/dialog/lazy";
import { useBotConfirmation } from "../features/room/ConfirmBasic";
import { LobbyLayout } from "../features/room/styles";
import { useRoomDraft } from "../features/room/useRoomDraft";
import { reportSettingFailure } from "../features/saves";
import { autoSave, type Entry, useSaves } from "../features/saves/index";
import { useSaveProtection } from "../features/saves/SaveProtection";
import { sessionActions, useMatch } from "../features/session";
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
import { Panel, PanelScrollBody } from "../shared/ui/Panel";
import { AppHeader } from "./AppHeader";
import { ErrorNotice } from "./ErrorNotice";
import { jumpToWork } from "./jumpToWork";
import { NavigationHints } from "./NavigationHints";
import { ScreenKeyboard } from "./ScreenKeyboard";
import { currentScene, type Page } from "./scene";
import { useDevices } from "./useDevices";
import { useViewport } from "./useViewport";

const Lan = lazy(() =>
  import("../pages/Lan/index").then(({ Lan }) => ({ default: Lan })),
);

function LocalMenu({
  resume,
  leave,
  confirm,
  requestLeave,
}: {
  resume: () => void;
  leave: () => void;
  confirm: boolean;
  requestLeave: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <Panel
      layout={{ width: 360, height: "content", scroll: "body" }}
      ref={dialog}
      onClose={resume}
    >
      <PanelScrollBody>
        <div
          css={{
            display: "grid",
            gap: 12,
            button: {
              position: "relative",
              padding: 12,
              "@media (pointer: coarse)": { minHeight: 44 },
            },
          }}
        >
          {confirm && <p>{text(t, "multiplayer.room.leave.prompt")}</p>}
          <div data-menu-hints="" css={{ textAlign: "center" }} />
          <button type="button" data-cancel="" onClick={resume}>
            {confirm
              ? text(t, "shared.cancel.action")
              : text(t, "match.resume.action")}
            <span data-key-slot="" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirm) leave();
              else {
                requestLeave();
                dialog.current?.querySelector("button")?.focus();
              }
            }}
          >
            {text(t, "navigation.home.action")}
            <span data-key-slot="" />
          </button>
        </div>
      </PanelScrollBody>
    </Panel>
  );
}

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
  const { lan, setLan, lanDraft, setLanDraft, exit } = useLanEntry();
  const [page, setPage] = useState<Page>("home");
  const [showUnreadable, setShowUnreadable] = useState(false);
  const settings = useSettings(reportSettingFailure, jumpToWork);
  const input = useDevices(settings);
  const hints = settings.hints === "auto" ? input.device : settings.hints;

  const [localMenu, showMenu] = useState<"menu" | "confirm">();
  function exitLan() {
    showMenu(undefined);
    exit();
  }
  function requestLanExit() {
    if (lanDraft || (game && !game.result)) showMenu("confirm");
    else exitLan();
  }
  function menu() {
    if (!lan) return setPaused(true);
    if (game && !game.result) showMenu("menu");
    else requestLanExit();
  }
  const viewportProps = useViewport(settings);
  const game = useMatch((state) => state.game);
  const leave = useMatch((state) => state.leave);
  const [help, setHelp] = useState(false);
  const paused = useMatch((s) => s.paused);
  const setPaused = useMatch((s) => s.pause);
  const playback = useMatch((s) => s.playback);

  const scene = currentScene(page, !!draft, { game, playback });
  const [saved, setSaved] = useState(false);
  const { save, remove } = useSaves();
  const { protect, auto, protection } = useSaveProtection();
  const { confirmBots, confirmation } = useBotConfirmation();
  function openEntry({ id, snapshot }: Entry) {
    if (snapshot.state.result) {
      setPage("records");
      void sessionActions().watch(snapshot);
      return;
    }
    const { record } = snapshot;
    confirmBots(record.config.mode, record.config.bots ?? {}, (bots) => {
      function open() {
        setPage("lobby");
        selectMode(record.config.mode);
        const config =
          bots === record.config.bots || !record.config.bots
            ? record.config
            : { ...record.config, bots };
        sessionActions().restore({
          ...snapshot,
          record: { ...record, config },
        });
      }
      if (id === "auto") open();
      else protect(open);
    });
  }
  function saveProgress(exit: boolean, id?: string, name?: string) {
    const current = sessionActions().snapshot();
    if (!current) return false;
    if (exit) {
      if (autoSave(current)) {
        leaveScene();
        setPage("home");
      }
      return false;
    }
    if (!save(current, id, name)) return false;
    setSaved(true);
    return true;
  }
  const [reference, setReference] = useState<Reference>();
  function leaveScene() {
    setHelp(false);
    setSaved(false);
    clear();
    leave();
  }

  function goHome() {
    if (scene === "result") leaveScene();
    setPage("home");
  }
  function restart() {
    const current = sessionActions().snapshot();
    if (!current) return;
    const { config } = current.record;
    confirmBots(config.mode, config.bots ?? {}, (bots) => {
      leaveScene();
      void sessionActions().start({ ...config, bots });
    });
  }
  function watchResult() {
    const current = sessionActions().snapshot();
    if (!current) return;
    leaveScene();
    setPage("records");
    void sessionActions().watch(current);
  }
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
                onHome={lan ? requestLanExit : goHome}
                onBack={leaveScene}
                onPause={() => {
                  setHelp(false);
                  setSaved(false);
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
              {lan && localMenu && (
                <LocalMenu
                  confirm={localMenu === "confirm"}
                  requestLeave={requestLanExit}
                  resume={() => showMenu(undefined)}
                  leave={exitLan}
                />
              )}
              {game && paused && (
                <PausePanel
                  mode={game.mode}
                  round={game.round}
                  saved={saved}
                  resume={() => setPaused(false)}
                  save={saveProgress}
                  abandon={() => {
                    if (remove("auto")) leaveScene();
                  }}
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
