import { css } from "@emotion/react";
import {
  ArrowLeft,
  BookOpen,
  CircleQuestionMark,
  House,
  LibraryBig,
  Pause,
  RotateCw,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { About } from "../../features/about";
import type { Reference } from "../../features/reference/dialog";
import { useMatch } from "../../features/session";
import { Playback } from "../../features/session/replay/Playback";
import { Settings } from "../../features/settings/ui";
import type { SettingsState } from "../../features/settings/useSettings";
import { referenceLabels } from "../../game/messages";
import type { ExactProps } from "../../shared/exactProps";
import { text } from "../../shared/i18n/translator";
import { stageSize } from "../../shared/styles/mixins";
import { spacing } from "../../shared/styles/tokens";
import { ButtonIcon, IconButton } from "../../shared/ui/Button";
import { FourPointStar } from "../../shared/ui/FourPointStar";
import type { Scene } from "../scene";

const header = css({
  position: "relative",
  fontSize: stageSize({ base: 16, limit: 27, screenMin: 13 }),
  "@media (pointer: coarse)": {
    "& > div > button": {
      minHeight: "var(--header-height)",
      minWidth: "var(--header-height)",
    },
  },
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
  "& > strong": {
    display: "inline-flex",
    alignItems: "center",
    gap: "0.3em",
    color: "var(--accent)",
  },
  "& > span": {
    color: "var(--text)",
    borderLeft: "1px solid var(--border)",
    paddingLeft: 16,
  },
});
const topActions = css({
  marginLeft: "auto",
  display: "flex",
  alignItems: "center",
  gap: spacing.md,
  "& > button:where(:not([data-icon-button]))": {
    background: "transparent",
    border: 0,
    padding: "5px 7px",
  },
});

interface NavigationProps {
  scene: Scene | "lan" | "lanEntry";
  onHome: () => void;
  onBack: () => void;
  onPause: () => void;
}
function Navigation({ scene, onHome, onBack, onPause }: NavigationProps) {
  const { t } = useTranslation();
  const busy = useMatch((s) => s.busy);
  switch (scene) {
    case "home":
      return null;
    case "lan":
    case "lanEntry":
    case "lobby":
    case "records":
      return (
        <>
          {scene === "lan" &&
            busy &&
            text(t, "multiplayer.connection.pending.status")}
          <button data-home-link="" type="button" onClick={onHome}>
            <ButtonIcon icon={House} />
            {text(t, "navigation.home.action")}
          </button>
        </>
      );
    case "match":
      return (
        <IconButton
          icon={Pause}
          label={text(t, "match.pause.action")}
          variant="pause"
          onClick={onPause}
        />
      );
    case "selection":
    case "result":
    case "playback":
      return (
        <IconButton
          icon={ArrowLeft}
          label={text(t, "shared.back.action")}
          hint={scene === "playback" ? "back" : undefined}
          variant="return"
          onClick={onBack}
        />
      );
    default:
      return scene satisfies never;
  }
}
interface HeaderProps extends NavigationProps {
  settings: SettingsState;
  paused: boolean;
  protecting: boolean;
  help: boolean;
  onHelp: () => void;
  onReference: (item: Reference) => void;
  onRestart: () => void;
  onWatch: () => void;
}
export function AppHeader<P>({
  settings,
  paused,
  protecting,
  help,
  onHelp,
  onReference,
  onRestart,
  onWatch,
  ...navigation
}: ExactProps<HeaderProps, P>) {
  const { scene, onHome } = navigation;
  const { t } = useTranslation();
  const renderTitle = () => {
    switch (scene) {
      case "lan":
        return <span>{text(t, "multiplayer.title")}</span>;
      case "lobby":
        return <span>{text(t, "setup.title")}</span>;
      case "records":
        return <span>{text(t, "history.title")}</span>;
      default:
        return null;
    }
  };
  return (
    <header
      data-region="header"
      css={header}
      data-home={scene === "home"}
      inert={protecting || paused}
    >
      {scene === "playback" ? (
        <Playback />
      ) : (
        scene !== "home" && (
          <>
            <strong>
              <FourPointStar />
              {text(t, "menu.name")}
            </strong>
            {renderTitle()}
          </>
        )
      )}
      <div css={topActions}>
        {scene === "result" && (
          <>
            <button type="button" onClick={onRestart}>
              <ButtonIcon icon={RotateCw} />
              {text(t, "match.restart.action")}
            </button>
            <button type="button" onClick={onWatch}>
              {text(t, "history.replay.watch.action")}
            </button>
            <button data-home-link="" type="button" onClick={onHome}>
              <ButtonIcon icon={House} />
              {text(t, "match.home.action")}
            </button>
          </>
        )}
        {(scene === "match" || scene === "result") && !paused && (
          <button type="button" aria-expanded={help} onClick={onHelp}>
            <ButtonIcon icon={CircleQuestionMark} />
            {text(t, "match.help.title")}
          </button>
        )}

        {scene !== "playback" &&
          (["rules", "archives"] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                onReference(item);
              }}
            >
              <ButtonIcon icon={item === "rules" ? BookOpen : LibraryBig} />
              {text(t, referenceLabels[item].open)}
            </button>
          ))}

        <Settings {...settings} />
        {scene === "home" && <About />}
        <Navigation {...navigation} />
      </div>
    </header>
  );
}
