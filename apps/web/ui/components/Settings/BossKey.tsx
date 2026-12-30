import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { bossShortcut, bossUrl } from "../../../application/settings";
import type { ExactProps } from "../../exactProps";
import { jumpToWork, shortcutName } from "../../hooks/bossKey";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { spacing } from "../../styles/tokens";
import { Button, CloseButton } from "../Button";
import { HelpTip } from "../HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../Panel";
import { ConfigurableSetting } from "./ConfigurableSetting";
import { SettingChoice } from "./SettingChoice";

export function BossKey<P>({
  bossKey,
  setBossKey,
}: ExactProps<Pick<SettingsState, "bossKey" | "setBossKey">, P>) {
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
  const historyLabel = copy(t, "boss.replaceHistory");
  const title = copy(t, "boss.configure");
  const url = bossUrl(bossKey);
  return (
    <>
      <ConfigurableSetting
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
              {copy(t, "boss.shortcut")}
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
                  ? copy(t, "boss.record")
                  : bossKey.shortcut
                      .replace("Backquote", "`")
                      .replaceAll("+", " + ")}
              </Button>
            </div>
            {invalid && (
              <small role="alert">{copy(t, "boss.unsupported")}</small>
            )}
            <div>
              {copy(t, "boss.destination")}
              <SettingChoice
                name="bossTarget"
                label={copy(t, "boss.destination")}
                value={bossKey.target}
                format={(key) =>
                  copy(t, key === "custom" ? "boss.customUrl" : `boss.${key}`)
                }
                onChange={(target) => setBossKey({ target })}
              />
            </div>
            {bossKey.target === "custom" && (
              <label>
                {copy(t, "boss.customUrl")}
                <input
                  type="url"
                  placeholder="https://"
                  css={{ minWidth: 0, width: "65%" }}
                  aria-invalid={!url}
                  value={bossKey.custom}
                  onChange={(e) => setBossKey({ custom: e.target.value })}
                />
              </label>
            )}
            {!url && <small role="alert">{copy(t, "boss.invalidUrl")}</small>}
            <div>
              <span
                css={{ display: "flex", alignItems: "center", gap: spacing.sm }}
              >
                <label htmlFor={historyId}>{historyLabel}</label>
                <HelpTip
                  id={hintId}
                  label={copy(t, "settings.help", { label: historyLabel })}
                  text={copy(t, "boss.replaceHint")}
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
                {copy(t, "boss.jump")}
              </Button>
            </footer>
          </div>
        </PanelScrollBody>
      </Panel>
    </>
  );
}
