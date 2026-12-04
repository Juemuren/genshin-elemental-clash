import { MotionConfig } from "motion/react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../application/match";
import { copy } from "./i18n";
import { Lobby } from "./pages/Training/Lobby";
import { MatchScreen } from "./pages/Training/Match";
import { GlobalStyles } from "./styles/global";

export function App() {
  const { t, i18n } = useTranslation();
  useEffect(() => {
    document.title = copy(t, "title");
    document.documentElement.lang = i18n.resolvedLanguage ?? i18n.language;
  }, [t, i18n]);
  const active = useMatch((state) => state.game !== undefined);
  return (
    <MotionConfig reducedMotion="user">
      <GlobalStyles />
      <main className="shell">
        <header className="masthead">
          <span className="crest" aria-hidden="true">
            ✦
          </span>
          <strong>{copy(t, "brand")}</strong>
          <span className="brand-en">{copy(t, "brandEn")}</span>
        </header>
        {active ? <MatchScreen /> : <Lobby />}
      </main>
    </MotionConfig>
  );
}
