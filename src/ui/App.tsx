/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { MotionConfig } from "motion/react";
import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../application/match";
import type { RoomDraft } from "../application/room";
import { Button } from "./components/Button";
import type { Reference } from "./components/ReferenceDialog";
import { copy } from "./i18n";
import { Lobby } from "./pages/Lobby";
import { MainMenu } from "./pages/MainMenu";
import { MatchScreen } from "./pages/Match";
import { CharacterSelection } from "./pages/Match/CharacterSelection";
import { GlobalStyles } from "./styles/global";
import { radius, shadow, spacing, typography } from "./styles/tokens";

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
  summary: { cursor: "pointer", padding: 6 },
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
const backPrompt = css({
  position: "absolute",
  top: "100%",
  right: 12,
  maxWidth: 280,
  display: "grid",
  gap: spacing.sm,
  padding: 14,
  borderRadius: radius.lg,
  background: "var(--panel)",
  boxShadow: shadow.floating,
  p: { fontSize: typography.size.small },
  div: { display: "flex", gap: spacing.sm, justifyContent: "flex-end" },
  button: { padding: "5px 9px", fontSize: typography.size.compact },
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
    const saved = localStorage.getItem("display-ratio");
    return saved && Object.hasOwn(ratios, saved) ? (saved as Ratio) : "16:9";
  });
  const [landscape, setLandscape] = useState(
    () => localStorage.getItem("display-landscape") !== "false",
  );
  const [autoSelectTarget, setAutoSelectTarget] = useState(
    () => localStorage.getItem("auto-select-target") !== "false",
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
  const [back, setBack] = useState(false);
  const [reference, setReference] = useState<Reference>();
  function returnToLobby() {
    setHelp(false);
    setBack(false);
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
          <header css={header} data-home={home}>
            {!home && (
              <>
                <strong>✦ {copy(t, "menu.brand")}</strong>
                <small>{copy(t, "menu.brandEn")}</small>
              </>
            )}
            <div css={topActions}>
              {game && (
                <button
                  type="button"
                  aria-expanded={help}
                  onClick={() => {
                    setBack(false);
                    setHelp(!help);
                  }}
                >
                  {copy(t, "help.title")}
                </button>
              )}
              {(["rules", "archives"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setBack(false);
                    setReference(item);
                  }}
                >
                  {copy(t, `menu.${item}`)}
                </button>
              ))}
              <details css={settings}>
                <summary>{copy(t, "menu.settings")}</summary>
                <div>
                  <label>
                    {copy(t, "menu.aspectRatio")}
                    <select
                      value={ratio}
                      onChange={(event) => {
                        const value = event.target.value as Ratio;
                        setRatio(value);
                        localStorage.setItem("display-ratio", value);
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
                        localStorage.setItem(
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
                        localStorage.setItem(
                          "auto-select-target",
                          String(enabled),
                        );
                      }}
                    />
                  </label>
                </div>
              </details>
              {!home && !game && !draft && (
                <button type="button" onClick={() => setHome(true)}>
                  {copy(t, "menu.mainMenu")}
                </button>
              )}
              {(game || draft) && (
                <button
                  type="button"
                  data-return
                  aria-expanded={back}
                  onClick={() => {
                    setHelp(false);
                    if (!game || game.result) returnToLobby();
                    else setBack(!back);
                  }}
                >
                  {copy(t, "menu.back")}
                </button>
              )}
              {game && back && (
                <div css={backPrompt}>
                  <p>{copy(t, "match.leaveWarning")}</p>
                  <div>
                    <Button
                      type="button"
                      variant="danger"
                      onClick={returnToLobby}
                    >
                      {copy(t, "match.confirmLeave")}
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => setBack(false)}
                    >
                      {copy(t, "match.continue")}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </header>
          {home && <MainMenu onStart={() => setHome(false)} />}
          <section css={lobby} hidden={Boolean(home || game || draft)}>
            <Lobby selected={mode} select={selectMode} enter={setDraft} />
          </section>
          {game ? (
            <MatchScreen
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
