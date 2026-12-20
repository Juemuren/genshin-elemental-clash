import { css } from "@emotion/react";
import { MotionConfig } from "motion/react";
import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { lobbyModes } from "../../data/modes";
import { useMatch } from "../application/match";
import type { RoomDraft } from "../application/room";
import { autoSave, type Entry, useSaves } from "../application/saves";
import { AppHeader } from "./components/AppHeader";
import { ErrorNotice } from "./components/ErrorNotice";
import type { Reference } from "./components/ReferenceDialog";
import { SaveProtection } from "./components/SaveProtection";
import { useSettings } from "./hooks/useSettings";
import { useViewport } from "./hooks/useViewport";
import { copy } from "./i18n";
import { Lobby } from "./pages/Lobby";
import { MainMenu } from "./pages/MainMenu";
import { MatchScreen } from "./pages/Match";
import { CharacterSelection } from "./pages/Match/CharacterSelection";
import { PausePanel } from "./pages/Match/PausePanel";
import { Records } from "./pages/Records";
import { currentScene, type Page } from "./presentation/scene";
import { GlobalStyles } from "./styles/global";

const Lan = lazy(() =>
  import("./pages/Lan/index").then(({ Lan }) => ({ default: Lan })),
);
const ReferenceDialog = lazy(() => import("./components/ReferenceDialog"));

const viewport = css({
  position: "fixed",
  inset: 0,
  overflow: "clip",
  background:
    "radial-gradient(ellipse at center, var(--canvas-glow), var(--canvas-edge) 75%)",
});
const stage = css({
  position: "absolute",
  top: "50%",
  left: "50%",
  height: 720,
  // 原生模态框和弹出层位于浏览器顶层，不随舞台的 transform 旋转。
  '&[data-rotated="true"]': {
    "--dialog-width": "100dvh",
    "--dialog-height": "100vw",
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
  gridTemplateRows: "46px minmax(0, 1fr)",
  overflow: "clip",
});
const lobby = css({
  minHeight: 0,
  padding: "20px 28px",
  overflow: "clip",
  "&:not([hidden])": {
    display: "grid",
    gridTemplateRows: "auto auto minmax(0, 1fr)",
  },
});
export function App() {
  const { t, i18n } = useTranslation();
  useEffect(() => {
    document.title = copy(t, "menu.title");
    document.documentElement.lang = i18n.resolvedLanguage ?? i18n.language;
  }, [t, i18n]);

  const [lan, setLan] = useState(false);
  const [page, setPage] = useState<Page>("home");
  const [mode, selectMode] = useState<string>(lobbyModes[0]);
  const [draft, setDraft] = useState<RoomDraft>();

  const settings = useSettings();
  const viewportProps = useViewport(settings);
  const game = useMatch((state) => state.game);
  const leave = useMatch((state) => state.leave);
  const [help, setHelp] = useState(false);
  const paused = useMatch((s) => s.paused);
  const setPaused = useMatch((s) => s.pause);
  const playback = useMatch((s) => s.playback);

  const scene = currentScene(page, !!draft, { game, playback });
  const [saved, setSaved] = useState(false);
  const [replace, setReplace] = useState<{ proceed: () => void }>();
  const { entries, save, remove } = useSaves();
  const auto = entries.find((entry) => entry.id === "auto");
  function protect(proceed: () => void) {
    if (auto) setReplace({ proceed });
    else proceed();
  }
  function openEntry(entry: Entry) {
    const { snapshot } = entry;
    const watch = !!snapshot.state.result;
    function open() {
      setPage(watch ? "records" : "lobby");
      if (watch) useMatch.getState().watch(snapshot);
      else {
        selectMode(snapshot.record.config.mode);
        useMatch.getState().restore(snapshot);
      }
    }
    if (entry.id === "auto" || watch) open();
    else protect(open);
  }
  function saveProgress(exit: boolean, id?: string, name?: string) {
    const current = useMatch.getState().snapshot();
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
    setDraft(undefined);
    leave();
  }

  function goHome() {
    if (scene === "result") leaveScene();
    setPage("home");
  }
  function restart() {
    const current = useMatch.getState().snapshot();
    if (!current) return;
    leaveScene();
    void useMatch.getState().start(current.record.config);
  }
  function watchResult() {
    const current = useMatch.getState().snapshot();
    if (!current) return;
    leaveScene();
    setPage("records");
    void useMatch.getState().watch(current);
  }
  return (
    <MotionConfig reducedMotion="user">
      <GlobalStyles />
      <div css={viewport}>
        <main css={stage} {...viewportProps}>
          <AppHeader
            scene={lan ? "lan" : scene}
            settings={settings}
            paused={paused}
            protecting={!!replace}
            help={help}
            onHelp={() => setHelp(!help)}
            onReference={setReference}
            onRestart={restart}
            onWatch={watchResult}
            onHome={
              lan
                ? () => {
                    if (
                      !game ||
                      game.result ||
                      window.confirm(copy(t, "lan.confirm"))
                    )
                      setLan(false);
                  }
                : goHome
            }
            onBack={leaveScene}
            onPause={() => {
              setHelp(false);
              setSaved(false);
              setPaused(true);
            }}
          />
          {lan && (
            <Suspense fallback={null}>
              <Lan />
            </Suspense>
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

          {!lan && scene === "home" && !replace && (
            <MainMenu
              onLan={() => setLan(true)}
              onStart={() => protect(() => setPage("lobby"))}
              auto={auto?.snapshot}
              resume={() => auto && openEntry(auto)}
              records={() => setPage("records")}
            />
          )}
          {scene === "records" && !replace && <Records open={openEntry} />}
          {replace && (
            <SaveProtection
              cancel={() => setReplace(undefined)}
              confirm={(keep) => {
                if (keep && auto && !save(auto.snapshot)) return;
                setReplace(undefined);
                replace.proceed();
              }}
            />
          )}
          <ErrorNotice />
          <section css={lobby} hidden={scene !== "lobby"}>
            <Lobby selected={mode} select={selectMode} enter={setDraft} />
          </section>
          {game ? (
            <MatchScreen
              key={scene === "playback" ? "replay" : "live"}
              help={help}
              closeHelp={() => setHelp(false)}
              autoSelectTarget={settings.autoSelectTarget}
            />
          ) : scene === "selection" && draft ? (
            <CharacterSelection draft={draft} />
          ) : null}
          <Suspense fallback={null}>
            {reference && (
              <ReferenceDialog
                key={reference}
                reference={reference}
                onClose={() => setReference(undefined)}
              />
            )}
          </Suspense>
        </main>
      </div>
    </MotionConfig>
  );
}
