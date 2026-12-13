/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button";
import { copy } from "../../i18n";
import { radius, shadow, typography } from "../../styles/tokens";

const overlay = css({
  position: "absolute",
  inset: 0,
  zIndex: 9,
  display: "grid",
  placeItems: "center",
  background: "var(--shadow-strong)",
  backdropFilter: "blur(4px)",
});
const panel = css({
  position: "relative",
  width: 416,
  padding: "30px 32px 24px",
  background: "linear-gradient(155deg,var(--panel),var(--canvas) 72%)",
  color: "var(--text)",
  border: "1px solid var(--hud-border)",
  borderRadius: 18,
  boxShadow: shadow.floating,
  display: "grid",
  gap: 12,
  h2: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    color: "var(--accent)",
    letterSpacing: 3,
    fontSize: 24,
    "&::before,&::after": {
      content: '""',
      width: 66,
      height: 1,
      background: "linear-gradient(to right,transparent,var(--selection-glow))",
    },
    "&::after": { transform: "rotate(180deg)" },
  },
  p: {
    textAlign: "center",
    fontSize: typography.size.compact,
    margin: "-6px 0 10px",
    letterSpacing: 1,
  },
  "> button": {
    padding: "12px 16px",
    borderRadius: radius["2xl"],
    fontWeight: typography.weight.medium,
  },
  "> button:not(:disabled):hover": { background: "var(--panel-raised)" },
  "> button:first-of-type": {
    background: "var(--accent)",
    letterSpacing: 2,
    "&:hover": { background: "var(--accent-hover)" },
  },
  footer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 18,
    marginTop: 8,
    borderTop: "1px solid var(--hud-border)",
    fontSize: typography.size.compact,
    color: "var(--text-muted)",
    button: { padding: "8px 16px" },
  },
});
export function PausePanel({
  mode,
  round,
  saved,
  resume,
  save,
  abandon,
}: {
  mode: string;
  round: number;
  saved: boolean;
  resume: () => void;
  save: (exit: boolean) => void;
  abandon: () => void;
}) {
  const { t } = useTranslation();
  const title = useId();
  const warning = useId();
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primary.current?.focus();
  }, []);
  return (
    <div css={overlay}>
      <dialog
        open
        css={panel}
        aria-modal="true"
        aria-labelledby={title}
        onKeyDown={(e) => {
          if (e.key === "Escape") resume();
        }}
      >
        <h2 id={title}>{copy(t, "records.paused")}</h2>
        <p>
          {mode} · {copy(t, "match.round", { round })}
        </p>
        <Button ref={primary} type="button" variant="primary" onClick={resume}>
          {copy(t, "match.continue")}
        </Button>
        <Button type="button" onClick={() => save(false)} disabled={saved}>
          {copy(t, saved ? "records.saved" : "records.save")}
        </Button>
        <Button type="button" onClick={() => save(true)}>
          {copy(t, "records.exit")}
        </Button>
        <footer>
          <span id={warning}>{copy(t, "match.leaveWarning")}</span>
          <Button
            type="button"
            variant="danger"
            aria-describedby={warning}
            onClick={abandon}
          >
            {copy(t, "match.confirmLeave")}
          </Button>
        </footer>
      </dialog>
    </div>
  );
}
