import { css } from "@emotion/react";
import { Settings as SettingsIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ratios, type SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { radius, spacing, typography } from "../../styles/tokens";
import { ButtonIcon, CloseButton } from "../Button";
import { Choice } from "../Choice";
import { HelpTip } from "../HelpTip";
import { useFullscreen } from "./hooks";

const tabLabels = {
  interfaceSettings: "settings.interfaceSettings",
  controlSettings: "settings.controlSettings",
} as const;

const ratioOptions = (Object.keys(ratios) as (keyof typeof ratios)[]).map(
  (key) => [key, key] as const,
);
const tabs = ["interfaceSettings", "controlSettings"] as const;

const settings = css({
  width: "min(560px, calc(var(--dialog-width, 100vw) - 24px))",
  height: "min(380px, calc(var(--dialog-height, 100dvh) - 24px))",
  maxHeight: "none",
  overflow: "hidden",
  color: "var(--text)",
  background: "var(--panel)",
  border: "1px solid var(--border)",
  borderRadius: radius["2xl"],
  padding: 20,
  "&[open]": {
    display: "grid",
    gridTemplateRows: "auto auto minmax(0, 1fr)",
    gap: spacing.md,
  },
  "&::backdrop": { background: "var(--scrim)" },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: typography.size.heading,
  },
  '[role="tablist"]': {
    display: "flex",
    borderBottom: "1px solid var(--border)",
  },
  '[role="tab"]': {
    flex: 1,
    padding: spacing.md,
    border: 0,
    borderRadius: 0,
    background: "transparent",
    color: "var(--text-muted)",
    "&:hover": { color: "var(--text)" },
    '&[aria-selected="true"]': {
      color: "var(--accent)",
      boxShadow: "inset 0 -3px var(--accent)",
      fontWeight: typography.weight.semibold,
    },
  },
  '[role="tabpanel"]': {
    overflowY: "auto",
    paddingInline: spacing.sm,
    "& > label, & > div": {
      minHeight: 56,
      borderBottom: "1px solid var(--border)",
    },
    small: {
      color: "var(--text-muted)",
      lineHeight: typography.lineHeight.relaxed,
    },
  },
  'label, [role="tabpanel"] > div': {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  "[role=combobox]": {
    "&::after": { content: "none" },
    border: "1px solid var(--control-border)",
    borderRadius: radius.sm,
    padding: "5px 24px 5px 8px",
    font: "inherit",
    color: "var(--text)",
    background:
      "linear-gradient(45deg, transparent 50%, var(--text-muted) 50%) right 12px center / 5px 5px no-repeat, linear-gradient(135deg, var(--text-muted) 50%, transparent 50%) right 7px center / 5px 5px no-repeat, var(--control)",
    cursor: "pointer",
  },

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
  keyboard,
  gamepad,
  hints,
  changeDevice,
  changeHints,
  autoSelectTarget,
  setRatio,
  setLandscape,
  setAutoSelectTarget,
}: SettingsState) {
  const { t } = useTranslation();
  const fullscreen = useFullscreen();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [active, setActive] =
    useState<(typeof tabs)[number]>("interfaceSettings");
  const targetId = useId();
  const hintId = useId();
  const title = copy(t, "menu.settings");
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <ButtonIcon icon={SettingsIcon} />
        {title}
      </button>
      <dialog
        ref={dialog}
        css={settings}
        aria-label={title}
        onClose={() => {
          setActive("interfaceSettings");
        }}
      >
        <header>
          <strong>{title}</strong>
          <CloseButton
            label={copy(t, "common.close")}
            onClick={() => dialog.current?.close()}
          />
        </header>
        <div role="tablist" aria-label={title}>
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`${id}-${tab}`}
              aria-controls={`${id}-${tab}-panel`}
              aria-selected={active === tab}
              tabIndex={active === tab ? 0 : -1}
              onClick={() => {
                setActive(tab);
              }}
              onKeyDown={(event) => {
                if (event.key !== "ArrowRight" && event.key !== "ArrowLeft")
                  return;
                event.preventDefault();
                const next = tabs[0] === tab ? tabs[1] : tabs[0];
                const button = document.getElementById(`${id}-${next}`);
                button?.focus();
                button?.click();
              }}
            >
              {copy(t, tabLabels[tab])}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id={`${id}-interfaceSettings-panel`}
          aria-labelledby={`${id}-interfaceSettings`}
          hidden={active !== "interfaceSettings"}
        >
          <div>
            {copy(t, "settings.aspectRatio")}
            <Choice
              label={copy(t, "settings.aspectRatio")}
              value={ratio}
              options={ratioOptions}
              onChange={setRatio}
            />
          </div>
          <label>
            {copy(t, "settings.fullscreen")}
            <input
              type="checkbox"
              disabled={!fullscreen.available || fullscreen.pending}
              checked={fullscreen.active}
              onChange={fullscreen.toggle}
            />
          </label>
          {!fullscreen.available && (
            <small>{copy(t, "settings.fullscreenUnavailable")}</small>
          )}
          {fullscreen.failed && (
            <small role="alert">{copy(t, "settings.fullscreenFailed")}</small>
          )}
          <label>
            {copy(t, "settings.forceLandscape")}
            <input
              type="checkbox"
              checked={landscape}
              onChange={(event) => setLandscape(event.target.checked)}
            />
          </label>
        </div>
        <div
          role="tabpanel"
          id={`${id}-controlSettings-panel`}
          aria-labelledby={`${id}-controlSettings`}
          hidden={active !== "controlSettings"}
        >
          <div>
            <label htmlFor={targetId}>
              {copy(t, "settings.autoSelectTarget")}
            </label>
            <HelpTip
              id={hintId}
              label={copy(t, "settings.autoSelectTargetHelp")}
              text={copy(t, "settings.autoSelectTargetHint")}
            />
            <input
              id={targetId}
              aria-describedby={hintId}
              type="checkbox"
              checked={autoSelectTarget}
              onChange={(event) => setAutoSelectTarget(event.target.checked)}
            />
          </div>
          {(["keyboard", "gamepad"] as const).map((device) => (
            <label key={device}>
              {copy(
                t,
                device === "keyboard"
                  ? "settings.keyboard"
                  : "settings.gamepad",
              )}
              <input
                type="checkbox"
                checked={device === "keyboard" ? keyboard : gamepad}
                onChange={(e) => changeDevice(device, e.target.checked)}
              />
            </label>
          ))}
          <label>
            {copy(t, "settings.hints")}
            <select
              value={hints}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "none" || v === "keyboard" || v === "gamepad")
                  changeHints(v);
              }}
            >
              {(["none", "keyboard", "gamepad"] as const).map((v) => (
                <option key={v} value={v}>
                  {copy(
                    t,
                    v === "none"
                      ? "settings.hint_none"
                      : v === "keyboard"
                        ? "settings.hint_keyboard"
                        : "settings.hint_gamepad",
                  )}
                </option>
              ))}
            </select>
          </label>
        </div>
      </dialog>
    </>
  );
}
