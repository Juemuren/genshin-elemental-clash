import { css } from "@emotion/react";
import { Settings as SettingsIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ratios, type SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { radius, spacing } from "../../styles/tokens";
import { ButtonIcon } from "../Button";
import { useFullscreen } from "./hooks";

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
    "&:disabled": { opacity: 0.5, cursor: "not-allowed" },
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

export function Settings({
  ratio,
  landscape,
  autoSelectTarget,
  setRatio,
  setLandscape,
  setAutoSelectTarget,
}: SettingsState) {
  const { t } = useTranslation();
  const fullscreen = useFullscreen();
  return (
    <details css={settings}>
      <summary>
        <ButtonIcon icon={SettingsIcon} />
        {copy(t, "menu.settings")}
      </summary>
      <div>
        <label>
          {copy(t, "menu.aspectRatio")}
          <select
            value={ratio}
            onChange={(event) =>
              setRatio(event.target.value as keyof typeof ratios)
            }
          >
            {Object.keys(ratios).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          {copy(t, "menu.fullscreen")}
          <input
            type="checkbox"
            disabled={!fullscreen.available || fullscreen.pending}
            checked={fullscreen.active}
            onChange={fullscreen.toggle}
          />
        </label>
        {!fullscreen.available && (
          <small>{copy(t, "menu.fullscreenUnavailable")}</small>
        )}
        {fullscreen.failed && (
          <small role="alert">{copy(t, "menu.fullscreenFailed")}</small>
        )}
        <label>
          {copy(t, "menu.forceLandscape")}
          <input
            type="checkbox"
            checked={landscape}
            onChange={(event) => setLandscape(event.target.checked)}
          />
        </label>
        <label>
          {copy(t, "menu.autoSelectTarget")}
          <input
            type="checkbox"
            checked={autoSelectTarget}
            onChange={(event) => setAutoSelectTarget(event.target.checked)}
          />
        </label>
      </div>
    </details>
  );
}
