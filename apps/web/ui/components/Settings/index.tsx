import { css } from "@emotion/react";
import { Settings as SettingsIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type Ratio,
  ratios,
  type SettingsState,
} from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { panelQueries } from "../../styles/contracts";
import { dialogLayout, scrollBody } from "../../styles/mixins";
import { radius, spacing, typography } from "../../styles/tokens";
import { ButtonIcon, CloseButton } from "../Button";
import { Choice } from "../Choice";
import { HelpTip } from "../HelpTip";
import { useFullscreen } from "./hooks";

const tabLabels = {
  interfaceSettings: "settings.interfaceSettings",
  controlSettings: "settings.controlSettings",
} as const;

const hintLabels = {
  none: "settings.hint_none",
  keyboard: "settings.hint_keyboard",
  gamepad: "settings.hint_gamepad",
} as const satisfies { [K in SettingsState["hints"]]: `settings.hint_${K}` };
const ratioKeys = Object.keys(ratios) as (keyof typeof ratios)[];
const tabs = ["interfaceSettings", "controlSettings"] as const;

const compactSettings = {
  "header button,button[aria-describedby]": {
    width: 44,
    height: 44,
    padding: 0,
  },
  "button svg": { width: 24, height: 24 },
  "[role=tab]": { minHeight: 46, padding: "8px 12px" },
  "[role=tabpanel]": {
    paddingInline: 4,
    "& > label, & > div": { minHeight: 58 },
    small: { fontSize: "1rem" },
  },
  "[role=combobox]": { minHeight: 44, minWidth: 118 },
  "[role=listbox] > button": { minHeight: 50, fontSize: "1.125rem" },
  "[role=tooltip]": { fontSize: "1.0625rem" },
  "input[type=checkbox]": {
    "--track-width": "56px",
    "--track-height": "32px",
  },
} as const;

const settings = css({
  ...dialogLayout({ width: 560, height: 408, scroll: "body" }),
  container: "settings / size",
  color: "var(--text)",
  background: "var(--panel)",
  border: "1px solid var(--border)",
  borderRadius: radius["2xl"],
  padding: 20,
  "&[open]": {
    display: "grid",
    gridTemplateRows: "auto minmax(0, 1fr)",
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
    minWidth: 112,
    minHeight: 38,
    textAlign: "left",
    "&::after": { content: "none" },
    border: "1px solid var(--control-border)",
    borderRadius: radius.lg,
    padding: "6px 30px 6px 12px",
    font: "inherit",
    color: "var(--text)",
    background:
      "linear-gradient(45deg, transparent 50%, var(--text-muted) 50%) right 12px center / 5px 5px no-repeat, linear-gradient(135deg, var(--text-muted) 50%, transparent 50%) right 7px center / 5px 5px no-repeat, var(--control)",
    cursor: "pointer",
  },

  label: { cursor: "pointer", minHeight: 44 },
  "label[for]": { flexGrow: 1, justifyContent: "flex-start" },
  "input[type=checkbox]": {
    "--track-width": "48px",
    "--track-height": "28px",
    appearance: "none",
    display: "grid",
    alignItems: "center",
    position: "relative",
    width: "var(--track-width)",
    height: 44,
    flex: "none",
    margin: 0,
    cursor: "pointer",
    borderRadius: radius.lg,
    "&:disabled": { opacity: 0.5, cursor: "not-allowed" },
    "&::before,&::after": {
      content: '""',
      gridArea: "1 / 1",
      borderRadius: 999,
    },
    "&::before": {
      boxSizing: "border-box",
      width: "var(--track-width)",
      height: "var(--track-height)",
      background: "var(--inset)",
      border: "1px solid var(--control-border)",
    },
    "&::after": {
      width: "calc(var(--track-height) - 8px)",
      aspectRatio: "1",
      marginLeft: 4,
      background: "var(--control-indicator)",
    },
    "&:checked::before": {
      background: "var(--control-checked)",
      borderColor: "var(--control-checked-border)",
    },
    "&:checked::after": {
      transform: "translateX(calc(var(--track-width) - var(--track-height)))",
      background: "var(--control-checked-indicator)",
    },
    "@media (prefers-reduced-motion: no-preference)": {
      "&::after": { transition: "transform 140ms ease-out" },
    },
  },
  "@media (pointer: coarse)": {
    // 用 rem 跟随系统和浏览器的字体大小设置。
    fontSize: "1.125rem",
    padding: "6px 16px",
    "&[open]": { gap: 6 },
    header: { fontSize: "1.375rem" },
    ...compactSettings,
  },
  // 弹窗自身是查询容器，窄窗口按容器宽度收紧排版。
  [panelQueries.settingsCompactWidth]: compactSettings,
  [panelQueries.settingsCompactHeight]: {
    "header, [role=tablist]": { gridArea: "1/1" },
    "[role=tablist]": {
      justifySelf: "center",
      width: "min(240px, calc(100% - 112px))",
    },
    "[role=tab]": { minHeight: 44, padding: "6px 8px", whiteSpace: "nowrap" },
    "[role=tabpanel]": {
      "& > label, & > div": { minHeight: 56 },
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
  const ratioOptions: readonly (readonly [Ratio, string])[] = [
    ["auto", copy(t, "settings.aspectRatioAuto")],
    ...ratioKeys.map((key) => [key, key] as const),
  ];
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
        <div css={{ display: "grid", gap: "inherit" }}>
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
        </div>
        <div
          css={scrollBody}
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
          css={scrollBody}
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
          <div>
            {copy(t, "settings.hints")}
            <Choice
              label={copy(t, "settings.hints")}
              value={hints}
              options={(
                Object.keys(hintLabels) as (keyof typeof hintLabels)[]
              ).map((key) => [key, copy(t, hintLabels[key])] as const)}
              onChange={changeHints}
            />
          </div>
        </div>
      </dialog>
    </>
  );
}
