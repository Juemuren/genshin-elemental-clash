import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../../game/messages";
import { bossShortcut, bossUrl } from "../../../game/preferences";
import type { ExactProps } from "../../../shared/exactProps";
import { shortcutName } from "../../../shared/input/bossKey";
import { textField } from "../../../shared/styles/textField";
import { spacing } from "../../../shared/styles/tokens";
import { Button, CloseButton } from "../../../shared/ui/Button";
import { HelpTip } from "../../../shared/ui/HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../../../shared/ui/Panel";
import type { SettingsState } from "../useSettings";
import { SettingChoice } from "./SettingChoice";
import { SettingToggle } from "./SettingToggle";

export function BossKey<P>({
  bossKey,
  setBossKey,
  jumpToWork,
}: ExactProps<
  Pick<SettingsState, "jumpToWork" | "bossKey" | "setBossKey">,
  P
>) {
  const { t } = useTranslation();
  const [recording, record] = useState(false);
  const [invalid, warn] = useState(false);
  useEffect(() => {
    if (!recording) return;
    function capture(e: KeyboardEvent) {
      e.preventDefault();
      e.stopPropagation();
      if (
        e.repeat ||
        e.isComposing ||
        ["Control", "Alt", "Shift", "Meta"].includes(e.key)
      )
        return;
      if (e.key !== "Escape") {
        const shortcut = bossShortcut.safeParse(shortcutName(e));
        if (!shortcut.success) {
          warn(true);
          return;
        }
        setBossKey({ shortcut: shortcut.data });
      }
      record(false);
      warn(false);
    }
    window.addEventListener("keydown", capture, true);
    return () => window.removeEventListener("keydown", capture, true);
  }, [recording, setBossKey]);
  const dialog = useRef<HTMLDialogElement>(null);
  const historyId = useId();
  const hintId = useId();
  const historyLabel = copy(t, "settings.boss.replaceHistory");
  const title = copy(t, "settings.boss.configure");
  const url = bossUrl(bossKey);
  return (
    <>
      <SettingToggle
        setting="boss"
        enabled={bossKey.enabled}
        onChange={(enabled) => setBossKey({ enabled })}
        configure={() => dialog.current?.showModal()}
      />
      <Panel
        ref={dialog}
        layout={{ width: 480, height: "content", scroll: "body" }}
        aria-label={title}
      >
        <PanelHeader>
          <strong>{title}</strong>
          <CloseButton
            label={copy(t, "common.close")}
            onClick={() => dialog.current?.close()}
          />
        </PanelHeader>
        <PanelScrollBody data-scroll="">
          <div
            css={{
              display: "grid",
              padding: spacing.sm,
              gap: spacing.md,
              "& > div": {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: spacing.sm,
              },
              footer: { textAlign: "end" },
            }}
          >
            <div data-recording={recording ? "" : undefined}>
              {copy(t, "settings.boss.shortcut")}
              <Button
                type="button"
                onClick={(e) => {
                  e.currentTarget.focus();
                  record(true);
                }}
                onBlur={() => {
                  record(false);
                  warn(false);
                }}
              >
                {recording
                  ? copy(t, "settings.boss.record")
                  : bossKey.shortcut
                      .replace("Backquote", "`")
                      .replaceAll("+", " + ")}
              </Button>
            </div>
            {invalid && (
              <small role="alert">{copy(t, "settings.boss.unsupported")}</small>
            )}
            <div>
              {copy(t, "settings.boss.destination")}
              <SettingChoice
                name="bossTarget"
                label={copy(t, "settings.boss.destination")}
                value={bossKey.target}
                format={(key) =>
                  copy(
                    t,
                    key === "custom"
                      ? "settings.boss.customUrl"
                      : `settings.boss.${key}`,
                  )
                }
                onChange={(target) => setBossKey({ target })}
              />
            </div>
            <input
              type="url"
              aria-label={copy(t, "settings.boss.customUrl")}
              placeholder="https://"
              css={textField}
              aria-invalid={!url}
              value={bossKey.target === "custom" ? bossKey.custom : (url ?? "")}
              onChange={(e) =>
                setBossKey({ target: "custom", custom: e.target.value })
              }
            />
            {!url && (
              <small role="alert">{copy(t, "settings.boss.invalidUrl")}</small>
            )}
            <div>
              <span
                css={{ display: "flex", alignItems: "center", gap: spacing.sm }}
              >
                <label htmlFor={historyId}>{historyLabel}</label>
                <HelpTip
                  id={hintId}
                  label={copy(t, "settings.help", { label: historyLabel })}
                  text={copy(t, "settings.boss.replaceHint")}
                />
              </span>
              <input
                id={historyId}
                aria-describedby={hintId}
                type="checkbox"
                checked={bossKey.replace}
                onChange={(e) => setBossKey({ replace: e.target.checked })}
              />
            </div>
            <footer>
              <Button
                type="button"
                disabled={!url}
                onClick={() => jumpToWork(bossKey)}
              >
                {copy(t, "settings.boss.jump")}
              </Button>
            </footer>
          </div>
        </PanelScrollBody>
      </Panel>
    </>
  );
}
