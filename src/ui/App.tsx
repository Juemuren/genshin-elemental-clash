/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../application/match";
import type { LocalMatchDraft } from "../content/mode-setup";
import { copy } from "./i18n";
import { Lobby } from "./pages/Lobby";
import { MatchScreen } from "./pages/Match";
import { CharacterSelection } from "./pages/Match/CharacterSelection";
import { GlobalStyles } from "./styles/global";

const viewport = css({
  position: "fixed",
  inset: 0,
  overflow: "clip",
  background: "radial-gradient(ellipse at center, #16273a, #070c15 75%)",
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
  gap: 12,
  padding: "0 18px",
  background: "#0c1828",
  zIndex: 6,
  strong: { color: "var(--gold)" },
  small: { color: "var(--muted)", letterSpacing: "0.16em" },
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
    border: "1px solid var(--line)",
    borderRadius: 10,
    padding: 14,
    display: "grid",
    gap: 12,
  },
  label: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  select: {
    appearance: "none",
    border: "1px solid #4b677d",
    borderRadius: 5,
    padding: "5px 24px 5px 8px",
    font: "inherit",
    color: "var(--text)",
    background:
      "linear-gradient(45deg, transparent 50%, #97c5d4 50%) right 12px center / 5px 5px no-repeat, linear-gradient(135deg, #97c5d4 50%, transparent 50%) right 7px center / 5px 5px no-repeat, #132337",
    cursor: "pointer",
  },
  option: { background: "#132337", color: "var(--text)" },
  "input[type=checkbox]": {
    appearance: "none",
    width: 30,
    height: 16,
    margin: 0,
    flex: "0 0 auto",
    border: "1px solid #567189",
    background: "#0e1b2c",
    borderRadius: 9,
    cursor: "pointer",
    "&::before": {
      content: '""',
      display: "block",
      width: 10,
      height: 10,
      margin: 2,
      borderRadius: "50%",
      background: "#90a9bc",
    },
    "&:checked": { background: "#2a5d70", borderColor: "#77bcc8" },
    "&:checked::before": {
      transform: "translateX(14px)",
      background: "#e6f5ed",
    },
  },
});
const topActions = css({
  marginLeft: "auto",
  display: "flex",
  alignItems: "center",
  gap: 12,
  button: { background: "transparent", border: 0, padding: "5px 7px" },
  "button[data-return]": {
    color: "#ffccc8",
    background: "#53242c",
    border: "1px solid #b55c66",
    "&:hover": { background: "#70313a", borderColor: "#f0959c" },
  },
});
const backPrompt = css({
  position: "absolute",
  top: "100%",
  right: 12,
  maxWidth: 280,
  display: "grid",
  gap: 8,
  padding: 14,
  borderRadius: 8,
  background: "var(--panel)",
  boxShadow: "0 8px 24px #0008",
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
    document.title = copy(t, "title");
    document.documentElement.lang = i18n.resolvedLanguage ?? i18n.language;
  }, [t, i18n]);
  const [mode, selectMode] = useState("训练模式");
  const [draft, setDraft] = useState<LocalMatchDraft>();
  const [ratio, setRatio] = useState<Ratio>(() => {
    const saved = localStorage.getItem("display-ratio");
    return saved && Object.hasOwn(ratios, saved) ? (saved as Ratio) : "16:9";
  });
  const [landscape, setLandscape] = useState(
    () => localStorage.getItem("display-landscape") !== "false",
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
          <header css={header}>
            <strong>✦ {copy(t, "brand")}</strong>
            <small>{copy(t, "brandEn")}</small>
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
                  {copy(t, "help")}
                </button>
              )}
              <details css={settings}>
                <summary>{copy(t, "settings")}</summary>
                <div>
                  <label>
                    {copy(t, "aspectRatio")}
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
                    {copy(t, "forceLandscape")}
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
                </div>
              </details>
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
                  {copy(t, "back")}
                </button>
              )}
              {game && back && (
                <div css={backPrompt}>
                  <p>{copy(t, "leaveWarning")}</p>
                  <div>
                    <button type="button" onClick={returnToLobby}>
                      {copy(t, "confirmLeave")}
                    </button>
                    <button type="button" onClick={() => setBack(false)}>
                      {copy(t, "continue")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </header>
          <section css={lobby} hidden={Boolean(game || draft)}>
            <Lobby selected={mode} select={selectMode} enter={setDraft} />
          </section>
          {game ? (
            <MatchScreen help={help} closeHelp={() => setHelp(false)} />
          ) : draft ? (
            <CharacterSelection draft={draft} />
          ) : null}
        </main>
      </div>
    </MotionConfig>
  );
}
