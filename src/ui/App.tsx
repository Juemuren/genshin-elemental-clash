/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../application/match";
import { copy } from "./i18n";
import { Lobby } from "./pages/Lobby";
import { MatchScreen } from "./pages/Training/Match";
import { GlobalStyles } from "./styles/global";

const shellStyle = css({
  width: "min(1340px, 100%)",
  margin: "0 auto",
  padding: "0 clamp(1rem, 4vw, 3.5rem) 3rem",
});

const mastheadStyle = css({
  display: "flex",
  alignItems: "center",
  gap: "0.7rem",
  padding: "1.4rem 0",
  borderBottom: "1px solid var(--line)",
  marginBottom: "1.6rem",
});

const crestStyle = css({
  color: "var(--gold)",
  fontSize: "1.55rem",
});

const brandEnStyle = css({
  fontSize: "0.76rem",
  letterSpacing: "0.16em",
  color: "var(--muted)",
  marginLeft: "0.35rem",
});

export function App() {
  const { t, i18n } = useTranslation();
  useEffect(() => {
    document.title = copy(t, "title");
    document.documentElement.lang = i18n.resolvedLanguage ?? i18n.language;
  }, [t, i18n]);
  const [mode, selectMode] = useState("训练模式");
  const active = useMatch((state) => state.game !== undefined);
  return (
    <MotionConfig reducedMotion="user">
      <GlobalStyles />
      <main css={shellStyle}>
        <header css={mastheadStyle}>
          <span css={crestStyle} aria-hidden="true">
            ✦
          </span>
          <strong>{copy(t, "brand")}</strong>
          <span css={brandEnStyle}>{copy(t, "brandEn")}</span>
        </header>
        {active ? (
          <MatchScreen />
        ) : (
          <Lobby selected={mode} select={selectMode} />
        )}
      </main>
    </MotionConfig>
  );
}
