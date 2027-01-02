import { css } from "@emotion/react";
import {
  ArrowLeft,
  BookOpen,
  CircleQuestionMark,
  House,
  Info,
  LibraryBig,
  Pause,
  RotateCw,
  Settings,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Reference } from "../../features/reference/dialog";
import { referenceLabels } from "../../game/messages/text";
import type { ExactProps } from "../../shared/exactProps";
import { text } from "../../shared/i18n/translator";
import { stageSize, stageTouchSize } from "../../shared/styles/mixins";
import { spacing } from "../../shared/styles/tokens";
import { ButtonIcon, IconButton } from "../../shared/ui/Button";
import { FourPointStar } from "../../shared/ui/FourPointStar";
import type { Scene } from "../scene";

const header = css({
  position: "relative",
  fontSize: stageSize({ base: 16, limit: 27, screenMin: 13 }),
  "& > div > button": {
    minHeight: stageTouchSize,
    minWidth: stageTouchSize,
  },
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
  busy: boolean;
  onHome: () => void;
  onBack: () => void;
  onPause: () => void;
}
function Navigation({ busy, scene, onHome, onBack, onPause }: NavigationProps) {
  const { t } = useTranslation();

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
export interface SessionHeader extends NavigationProps {
  playback: ReactNode;
  paused: boolean;
  protecting: boolean;
  help: boolean;
  onHelp: () => void;
  onRestart: () => void;
  onWatch: () => void;
}
export function AppHeader<P>({
  session,
  onReference,
  onSettings,
  onAbout,
}: ExactProps<
  {
    session?: SessionHeader;
    onReference: (item: Reference) => void;
    onSettings: () => void;
    onAbout: () => void;
  },
  P
>) {
  const scene = session?.scene ?? "home";
  const { t } = useTranslation();
  const renderTitle = () => {
    // biome-ignore lint/nursery/useExhaustiveSwitchCases: 仅为有副标题的场景补充标题。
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
      inert={session?.protecting || session?.paused}
    >
      {scene === "playback"
        ? session?.playback
        : scene !== "home" && (
            <>
              <strong>
                <FourPointStar />
                {text(t, "menu.name")}
              </strong>
              {renderTitle()}
            </>
          )}
      <div css={topActions}>
        {session && scene === "result" && (
          <>
            <button type="button" onClick={session.onRestart}>
              <ButtonIcon icon={RotateCw} />
              {text(t, "match.restart.action")}
            </button>
            <button type="button" onClick={session.onWatch}>
              {text(t, "history.replay.watch.action")}
            </button>
            <button data-home-link="" type="button" onClick={session.onHome}>
              <ButtonIcon icon={House} />
              {text(t, "match.home.action")}
            </button>
          </>
        )}
        {session &&
          (scene === "match" || scene === "result") &&
          !session.paused && (
            <button
              type="button"
              aria-expanded={session.help}
              onClick={session.onHelp}
            >
              <ButtonIcon icon={CircleQuestionMark} />
              {text(t, "match.help.title")}
            </button>
          )}

        {scene !== "playback" &&
          (["rules", "archives"] as const).map((item) => (
            <button
              key={item}
              id={`menu-${item}`}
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
        <button
          id="menu-settings"
          type="button"
          aria-haspopup="dialog"
          onClick={onSettings}
        >
          <ButtonIcon icon={Settings} />
          {text(t, "menu.openSettings.action")}
        </button>
        {scene === "home" && (
          <button
            id="menu-about"
            type="button"
            aria-haspopup="dialog"
            onClick={onAbout}
          >
            <ButtonIcon icon={Info} />
            {text(t, "menu.openAbout.action")}
          </button>
        )}
        {session && <Navigation {...session} />}
      </div>
    </header>
  );
}
