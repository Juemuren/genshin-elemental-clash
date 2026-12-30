import { css } from "@emotion/react";
import { Settings as SettingsIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ExactProps } from "../../exactProps";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { choiceField } from "../../styles/choiceField";
import { panelQueries } from "../../styles/contracts";
import { radius, spacing, typography } from "../../styles/tokens";
import { ButtonIcon, CloseButton } from "../Button";
import { HelpTip } from "../HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../Panel";
import { BossKey } from "./BossKey";
import { useFullscreen } from "./hooks";
import { LlmSettings } from "./LlmSettings";
import { MctsSettings } from "./MctsSettings";
import { SettingChoice } from "./SettingChoice";

const tabs = ["interfaceSettings", "controlSettings", "aiSettings"] as const;

const compactSettings = {
  "[role=tab]": { minHeight: 46, padding: "8px 12px" },
  "[role=tabpanel]": {
    paddingInline: 4,
    "& > label, & > div": { minHeight: 58 },
    small: { fontSize: "1rem" },
  },
  ...choiceField({ minHeight: 44, minWidth: 118 }),
  "input[type=checkbox]": {
    "--track-width": "56px",
    "--track-height": "32px",
  },
} as const;

const settings = css({
  display: "contents",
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
    small: { lineHeight: typography.lineHeight.relaxed },
    "small:not([role=alert])": { color: "var(--text-muted)" },
  },
  'label, [role="tabpanel"] > div': {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  ...choiceField({
    minWidth: 112,
    minHeight: 38,
    padding: "6px 12px",
  }),

  label: { cursor: "pointer", minHeight: 44 },
  "label[for]": { justifyContent: "flex-start" },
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
    header: { fontSize: "1.375rem" },
    ...compactSettings,
  },
  // 弹窗自身是查询容器，窄窗口按容器宽度收紧排版。
  [panelQueries.settingsCompactWidth]: compactSettings,
  [panelQueries.settingsCompactHeight]: {
    "header, [role=tablist]": { gridArea: "1/1" },
    "[role=tablist]": {
      justifySelf: "center",
      width: "min(320px, calc(100% - 112px))",
    },
    "[role=tab]": { minHeight: 44, padding: "6px 8px", whiteSpace: "nowrap" },
    "[role=tabpanel]": {
      "& > label, & > div": { minHeight: 52 },
    },
  },
});

export function Settings<P>({
  ratio,
  landscape,
  keyboard,
  gamepad,
  hints,
  bossKey,
  setBossKey,
  changeDevice,
  changeHints,
  autoSelectTarget,
  setRatio,
  setLandscape,
  setAutoSelectTarget,
  llmBot,
  mctsBot,
  mctsProfile,
  setMctsBot,
  setMctsProfile,
  llmProvider,
  setLlmBot,
  setLlmProvider,
  llmTimeout,
  setLlmTimeout,
  llmProfile,
  setLlmProfile,
}: ExactProps<SettingsState, P>) {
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
      <Panel
        layout={{ width: 560, height: 448, scroll: "body" }}
        ref={dialog}
        container="settings"
        aria-label={title}
        onClose={(event) => {
          if (event.target !== event.currentTarget) return;
          setActive("interfaceSettings");
        }}
      >
        <div css={settings}>
          <div css={{ display: "grid", gap: "inherit" }}>
            <PanelHeader>
              <strong>{title}</strong>
              <CloseButton
                label={copy(t, "common.close")}
                onClick={() => dialog.current?.close()}
              />
            </PanelHeader>
            <div data-region="tabs" role="tablist" aria-label={title}>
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
                    const direction = event.key === "ArrowRight" ? 1 : -1;
                    const next = tabs.at(
                      (tabs.indexOf(tab) + direction) % tabs.length,
                    );
                    const button = document.getElementById(`${id}-${next}`);
                    button?.focus();
                    button?.click();
                  }}
                >
                  {copy(t, `settings.${tab}`)}
                </button>
              ))}
            </div>
          </div>
          <PanelScrollBody
            data-region="preferences"
            role="tabpanel"
            id={`${id}-interfaceSettings-panel`}
            aria-labelledby={`${id}-interfaceSettings`}
            hidden={active !== "interfaceSettings"}
          >
            <div>
              {copy(t, "settings.aspectRatio")}
              <SettingChoice
                label={copy(t, "settings.aspectRatio")}
                value={ratio}
                name="ratio"
                format={(key) =>
                  key === "auto" ? copy(t, "settings.aspectRatioAuto") : key
                }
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
          </PanelScrollBody>
          <PanelScrollBody
            data-region="preferences"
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
                style={{ marginInlineStart: "auto" }}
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
              <SettingChoice
                label={copy(t, "settings.hints")}
                value={hints}
                name="hints"
                format={(key) => copy(t, `settings.hint_${key}`)}
                onChange={changeHints}
              />
            </div>
            <BossKey bossKey={bossKey} setBossKey={setBossKey} />
          </PanelScrollBody>
          <PanelScrollBody
            data-region="preferences"
            role="tabpanel"
            id={`${id}-aiSettings-panel`}
            aria-labelledby={`${id}-aiSettings`}
            hidden={active !== "aiSettings"}
          >
            <LlmSettings
              {...{
                llmBot,
                llmProvider,
                setLlmBot,
                setLlmProvider,
                llmTimeout,
                setLlmTimeout,
                llmProfile,
                setLlmProfile,
              }}
            />
            <MctsSettings
              {...{ mctsBot, mctsProfile, setMctsBot, setMctsProfile }}
            />
          </PanelScrollBody>
        </div>
      </Panel>
    </>
  );
}
