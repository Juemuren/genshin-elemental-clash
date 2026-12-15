/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import {
  ArrowLeft,
  BookOpen,
  CircleQuestionMark,
  House,
  LibraryBig,
  Pause,
  RotateCw,
  Settings,
  X,
} from "lucide-react";
import { MotionConfig } from "motion/react";
import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../application/match";
import type { RoomDraft } from "../application/room";
import { autoSave, type Entry, useSaves } from "../application/saves";
import { Button, ButtonIcon, IconButton } from "./components/Button";
import type { Reference } from "./components/ReferenceDialog";
import { copy } from "./i18n";
import { Lobby } from "./pages/Lobby";
import { MainMenu } from "./pages/MainMenu";
import { MatchScreen } from "./pages/Match";
import { CharacterSelection } from "./pages/Match/CharacterSelection";
import { PausePanel } from "./pages/Match/PausePanel";
import { downloadSnapshot, Records } from "./pages/Records";
import { Playback } from "./pages/Records/Playback";
import { GlobalStyles } from "./styles/global";
import { radius, spacing } from "./styles/tokens";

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
  background: "var(--canvas)",
  display: "grid",
  gridTemplateRows: "46px minmax(0, 1fr)",
  overflow: "clip",
});
const header = css({
  position: "relative",
  display: "flex",
  alignItems: "center",
  gap: spacing.md,
  padding: "0 18px",
  background: "var(--header)",
  zIndex: 6,
  "&[data-home=true]": {
    background: "transparent",
    padding: "24px 4%",
    alignSelf: "start",
  },
  strong: { color: "var(--accent)" },
  small: { color: "var(--text-muted)", letterSpacing: "0.16em" },
});
const settings = css({
  position: "relative",
  summary: { display: "block", cursor: "pointer", padding: 6 },
  div: {
    position: "absolute",
    right: 0,
    top: "100%",
    width: 230,
    background: "var(--panel)",
    border: "1px solid var(--border)",
    borderRadius: radius["2xl"],
    padding: 14,
    display: "grid",
    gap: spacing.md,
  },
  label: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  select: {
    appearance: "none",
    border: "1px solid var(--control-border)",
    borderRadius: radius.sm,
    padding: "5px 24px 5px 8px",
    font: "inherit",
    color: "var(--text)",
    background:
      "linear-gradient(45deg, transparent 50%, var(--text-muted) 50%) right 12px center / 5px 5px no-repeat, linear-gradient(135deg, var(--text-muted) 50%, transparent 50%) right 7px center / 5px 5px no-repeat, var(--control)",
    cursor: "pointer",
  },
  option: { background: "var(--control)", color: "var(--text)" },
  "input[type=checkbox]": {
    appearance: "none",
    width: 30,
    height: 16,
    margin: 0,
    flex: "0 0 auto",
    border: "1px solid var(--control-border)",
    background: "var(--inset)",
    borderRadius: radius.xl,
    cursor: "pointer",
    "&::before": {
      content: '""',
      display: "block",
      width: 10,
      height: 10,
      margin: 2,
      borderRadius: radius.round,
      background: "var(--control-indicator)",
    },
    "&:checked": {
      background: "var(--control-checked)",
      borderColor: "var(--control-checked-border)",
    },
    "&:checked::before": {
      transform: "translateX(14px)",
      background: "var(--control-checked-indicator)",
    },
  },
});
const topActions = css({
  marginLeft: "auto",
  display: "flex",
  alignItems: "center",
  gap: spacing.md,
  "& > button": { background: "transparent", border: 0, padding: "5px 7px" },
  "button[data-pause]": {
    color: "var(--text-inverse)",
    background: "var(--accent)",
    "&:hover": { background: "var(--accent-hover)" },
  },
  "button[data-return]": {
    color: "var(--danger)",
    background: "var(--danger-surface)",
    border: "1px solid var(--danger-border)",
    "&:hover": {
      background: "var(--danger-hover)",
      borderColor: "var(--danger-border)",
    },
  },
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
const ratios = { "4:3": 960, "16:10": 1152, "16:9": 1280, "21:9": 1680 };
type Ratio = keyof typeof ratios;

// 浏览器可能禁用本地存储，设置仍可在本次会话中生效。
function readSetting(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    useSaves.setState({ error: { kind: "settingFailed" } });
  }
}

export function App() {
  const { t, i18n } = useTranslation();
  useEffect(() => {
    document.title = copy(t, "menu.title");
    document.documentElement.lang = i18n.resolvedLanguage ?? i18n.language;
  }, [t, i18n]);
  const [home, setHome] = useState(true);
  const [mode, selectMode] = useState("训练模式");
  const [draft, setDraft] = useState<RoomDraft>();
  const [ratio, setRatio] = useState<Ratio>(() => {
    const saved = readSetting("display-ratio");
    return saved && Object.hasOwn(ratios, saved) ? (saved as Ratio) : "16:9";
  });
  const [landscape, setLandscape] = useState(
    () => readSetting("display-landscape") !== "false",
  );
  const [autoSelectTarget, setAutoSelectTarget] = useState(
    () => readSetting("auto-select-target") !== "false",
  );
  const [size, setSize] = useState(() => [innerWidth, innerHeight]);
  useEffect(() => {
    const resize = () => setSize([innerWidth, innerHeight]);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const game = useMatch((state) => state.game);
  const leave = useMatch((state) => state.leave);
  const [help, setHelp] = useState(false);
  const paused = useMatch((s) => s.paused);
  const setPaused = useMatch((s) => s.pause);
  const playback = useMatch((s) => s.playback);
  const [records, setRecords] = useState(false);
  const [saved, setSaved] = useState(false);
  const [replace, setReplace] = useState<{ proceed: () => void }>();
  const { entries, error, dismiss, save, remove } = useSaves();
  const auto = entries.find((entry) => entry.id === "auto");
  function protect(proceed: () => void) {
    if (auto) setReplace({ proceed });
    else proceed();
  }
  function openEntry(entry: Entry) {
    const { snapshot } = entry;
    const watch = !!snapshot.state.result;
    function open() {
      setHome(false);
      setRecords(watch);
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
        returnToLobby();
        setHome(true);
      }
      return false;
    }
    if (!save(current, id, name)) return false;
    setSaved(true);
    return true;
  }
  const [reference, setReference] = useState<Reference>();
  function returnToLobby() {
    setHelp(false);
    setSaved(false);
    setDraft(undefined);
    leave();
  }
  const [width, height] = size;
  const rotated =
    landscape && width < height && matchMedia("(pointer: coarse)").matches;
  const scale = Math.min(
    (rotated ? height : width) / ratios[ratio],
    (rotated ? width : height) / 720,
  );
  return (
    <MotionConfig reducedMotion="user">
      <GlobalStyles />
      <div css={viewport}>
        <main
          css={stage}
          data-rotated={rotated}
          style={{
            width: ratios[ratio],
            transform: `translate(-50%, -50%) rotate(${rotated ? 90 : 0}deg) scale(${scale})`,
          }}
        >
          <header css={header} data-home={home} inert={!!replace || paused}>
            {playback ? (
              <Playback />
            ) : (
              !home && (
                <>
                  <strong>✦ {copy(t, "menu.brand")}</strong>
                  <small>{copy(t, "menu.brandEn")}</small>
                </>
              )
            )}
            <div css={topActions}>
              {game && !playback && game.result && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const current = useMatch.getState().snapshot();
                      if (current) {
                        leave();
                        setDraft(undefined);
                        void useMatch.getState().start(current.record.config);
                      }
                    }}
                  >
                    <ButtonIcon icon={RotateCw} />
                    {copy(t, "records.again")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const current = useMatch.getState().snapshot();
                      if (current) {
                        returnToLobby();
                        setRecords(true);
                        useMatch.getState().watch(current);
                      }
                    }}
                  >
                    {copy(t, "records.watch")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      returnToLobby();
                      setHome(true);
                    }}
                  >
                    <ButtonIcon icon={House} />
                    {copy(t, "records.home")}
                  </button>
                </>
              )}
              {game && !playback && !paused && (
                <button
                  type="button"
                  aria-expanded={help}
                  onClick={() => {
                    setHelp(!help);
                  }}
                >
                  <ButtonIcon icon={CircleQuestionMark} />
                  {copy(t, "help.title")}
                </button>
              )}
              {!playback &&
                (["rules", "archives"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => {
                      setReference(item);
                    }}
                  >
                    <ButtonIcon
                      icon={item === "rules" ? BookOpen : LibraryBig}
                    />
                    {copy(t, `menu.${item}`)}
                  </button>
                ))}
              <details css={settings}>
                <summary>
                  <ButtonIcon icon={Settings} />
                  {copy(t, "menu.settings")}
                </summary>
                <div>
                  <label>
                    {copy(t, "menu.aspectRatio")}
                    <select
                      value={ratio}
                      onChange={(event) => {
                        const value = event.target.value as Ratio;
                        setRatio(value);
                        writeSetting("display-ratio", value);
                      }}
                    >
                      {Object.keys(ratios).map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {copy(t, "menu.forceLandscape")}
                    <input
                      type="checkbox"
                      checked={landscape}
                      onChange={(event) => {
                        setLandscape(event.target.checked);
                        writeSetting(
                          "display-landscape",
                          String(event.target.checked),
                        );
                      }}
                    />
                  </label>
                  <label>
                    {copy(t, "menu.autoSelectTarget")}
                    <input
                      type="checkbox"
                      checked={autoSelectTarget}
                      onChange={(event) => {
                        const enabled = event.target.checked;
                        setAutoSelectTarget(enabled);
                        writeSetting("auto-select-target", String(enabled));
                      }}
                    />
                  </label>
                </div>
              </details>
              {!home && !game && !draft && !playback && (
                <button
                  type="button"
                  onClick={() => {
                    setRecords(false);
                    setHome(true);
                  }}
                >
                  <ButtonIcon icon={House} />
                  {copy(t, "menu.mainMenu")}
                </button>
              )}
              {game && !playback && !game.result && (
                <IconButton
                  icon={Pause}
                  label={copy(t, "records.pause")}
                  type="button"
                  data-pause
                  onClick={() => {
                    setHelp(false);
                    setSaved(false);
                    setPaused(true);
                  }}
                />
              )}
              {(playback || game?.result || (!game && draft)) && (
                <IconButton
                  icon={ArrowLeft}
                  label={copy(t, "menu.back")}
                  type="button"
                  data-return
                  onClick={returnToLobby}
                />
              )}
            </div>
          </header>
          {game && paused && (
            <PausePanel
              mode={game.mode}
              round={game.round}
              saved={saved}
              resume={() => setPaused(false)}
              save={saveProgress}
              abandon={() => {
                if (remove("auto")) returnToLobby();
              }}
            />
          )}
          {home && !replace && (
            <MainMenu
              onStart={() => protect(() => setHome(false))}
              auto={auto?.snapshot}
              resume={() => auto && openEntry(auto)}
              records={() => {
                setHome(false);
                setRecords(true);
              }}
            />
          )}
          {records && !game && !playback && !replace && (
            <Records open={openEntry} />
          )}
          {replace && (
            <div
              css={{
                position: "absolute",
                inset: 0,
                display: "grid",
                placeItems: "center",
                background: "var(--canvas-edge)",
                zIndex: 10,
              }}
            >
              <div
                role="dialog"
                aria-label={copy(t, "records.backup")}
                css={{
                  padding: 26,
                  maxWidth: 460,
                  borderRadius: 16,
                  background: "var(--panel)",
                  display: "grid",
                  gap: 16,
                }}
              >
                <p>{copy(t, "records.backup")}</p>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    if (auto && !save(auto.snapshot)) return;
                    setReplace(undefined);
                    replace.proceed();
                  }}
                >
                  {copy(t, "records.keep")}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setReplace(undefined);
                    replace.proceed();
                  }}
                >
                  {copy(t, "records.replace")}
                </Button>
                <Button type="button" onClick={() => setReplace(undefined)}>
                  {copy(t, "records.cancel")}
                </Button>
              </div>
            </div>
          )}
          {error && (
            <div
              role="alert"
              css={{
                position: "absolute",
                bottom: 20,
                left: "50%",
                transform: "translateX(-50%)",
                width: "max-content",
                maxWidth: "92%",
                display: "flex",
                alignItems: "center",
                gap: 12,
                borderRadius: 12,
                boxShadow: "0 6px 20px var(--shadow-strong)",
                border: "1px solid var(--hud-border)",
                fontSize: 14,
                button: { padding: "6px 12px" },
                background: "var(--panel)",
                padding: 16,
                zIndex: 20,
              }}
            >
              <span>
                {copy(t, `records.${error.kind}`)}
                {error.full && <> · {copy(t, "records.full")}</>}
              </span>
              {error.backup && (
                <Button
                  type="button"
                  onClick={() => error.backup && downloadSnapshot(error.backup)}
                >
                  {copy(t, "records.backupFile")}
                </Button>
              )}
              <IconButton
                icon={X}
                label={copy(t, "records.close")}
                type="button"
                onClick={dismiss}
              />
            </div>
          )}
          <section
            css={lobby}
            hidden={Boolean(home || game || draft || records)}
          >
            <Lobby selected={mode} select={selectMode} enter={setDraft} />
          </section>
          {game ? (
            <MatchScreen
              key={playback ? "replay" : "live"}
              help={help}
              closeHelp={() => setHelp(false)}
              autoSelectTarget={autoSelectTarget}
            />
          ) : draft ? (
            <CharacterSelection draft={draft} />
          ) : null}
        </main>
      </div>
      <Suspense fallback={null}>
        {reference && (
          <ReferenceDialog
            key={reference}
            reference={reference}
            onClose={() => setReference(undefined)}
          />
        )}
      </Suspense>
    </MotionConfig>
  );
}
