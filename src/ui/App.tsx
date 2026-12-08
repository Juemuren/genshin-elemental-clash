/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useMatch } from "../application/match";
import { copy } from "./i18n";
import { Lobby } from "./pages/Lobby";
import { MatchScreen } from "./pages/Training/Match";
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
  label: { display: "flex", justifyContent: "space-between", gap: 8 },
});
const topActions = css({
  marginLeft: "auto",
  display: "flex",
  alignItems: "center",
  gap: 12,
  button: { background: "transparent", border: 0, padding: "5px 7px" },
  "& > span": { color: "var(--muted)", fontSize: 13 },
  "& > span strong": { marginLeft: 3, fontVariantNumeric: "tabular-nums" },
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
const lobby = css({ minHeight: 0, padding: "20px 28px" });
const ratios = { "4:3": 960, "16:10": 1152, "16:9": 1280, "21:9": 1680 };
type Ratio = keyof typeof ratios;

export function App() {
  const { t, i18n } = useTranslation();
  useEffect(() => {
    document.title = copy(t, "title");
    document.documentElement.lang = i18n.resolvedLanguage ?? i18n.language;
  }, [t, i18n]);
  const [mode, selectMode] = useState("训练模式");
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
                <>
                  <span>{copy(t, "round", { round: game.round })}</span>
                  <span>
                    <Trans
                      i18nKey="ui.deck"
                      values={{ count: game.deckCount }}
                    />
                  </span>
                  <span>
                    <Trans
                      i18nKey="ui.discard"
                      values={{ count: game.discardCount }}
                    />
                  </span>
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
                </>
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
              {game && (
                <button
                  type="button"
                  aria-expanded={back}
                  onClick={() => {
                    setHelp(false);
                    if (game.result) returnToLobby();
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
          {game ? (
            <MatchScreen help={help} closeHelp={() => setHelp(false)} />
          ) : (
            <section css={lobby}>
              <Lobby selected={mode} select={selectMode} />
            </section>
          )}
        </main>
      </div>
    </MotionConfig>
  );
}
