import { css } from "@emotion/react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { searchDefaults } from "../../../game/preferences";
import type { ExactProps } from "../../../shared/exactProps";
import { text } from "../../../shared/i18n/translator";
import { spacing } from "../../../shared/styles/tokens";
import { Button, CloseButton } from "../../../shared/ui/Button";
import { HelpTip } from "../../../shared/ui/HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../../../shared/ui/Panel";
import type { SettingsState } from "../useSettings";
import { SettingChoice } from "./SettingChoice";
import { SettingToggle } from "./SettingToggle";

type Props = Pick<
  SettingsState,
  "mctsBot" | "mctsProfile" | "setMctsBot" | "setMctsProfile"
>;
const fields = css({
  display: "grid",
  gridTemplateColumns: "1fr auto auto",
  gap: spacing.sm,
  alignItems: "center",
  footer: { gridColumn: "1/-1", textAlign: "end", paddingTop: spacing.sm },
});
export function MctsSettings<P>({
  mctsBot,
  mctsProfile,
  setMctsBot,
  setMctsProfile,
}: ExactProps<Props, P>) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = text(t, "app.settings.mcts.title");
  return (
    <>
      <SettingToggle
        setting="mcts"
        enabled={mctsBot}
        onChange={setMctsBot}
        configure={() => dialog.current?.showModal()}
      />
      <Panel
        ref={dialog}
        layout={{ width: 440, height: "content", scroll: "body" }}
        aria-label={title}
      >
        <PanelHeader>
          <strong>{title}</strong>
          <CloseButton
            label={text(t, "shared.close.action")}
            onClick={() => dialog.current?.close()}
          />
        </PanelHeader>
        <PanelScrollBody>
          <div css={fields}>
            {(["depth", "iterations", "seconds", "exploration"] as const).map(
              (key) => {
                const label = text(t, `app.settings.mcts.${key}.label`);
                return (
                  <div key={key} css={{ display: "contents" }}>
                    <span>{label}</span>
                    <HelpTip
                      label={text(t, "app.settings.help.accessibleName", {
                        label,
                      })}
                      text={text(t, `app.settings.mcts.${key}.hint`)}
                    />
                    <SettingChoice
                      name={key}
                      placement="anchor"
                      label={label}
                      value={mctsProfile[key]}
                      format={(value) =>
                        key === "seconds"
                          ? text(t, "app.settings.bots.seconds.label", {
                              seconds: value,
                            })
                          : String(value)
                      }
                      onChange={(value) =>
                        setMctsProfile({ ...mctsProfile, [key]: value })
                      }
                    />
                  </div>
                );
              },
            )}
            <footer>
              <Button
                type="button"
                onClick={() => setMctsProfile(searchDefaults)}
              >
                {text(t, "app.settings.mcts.reset.action")}
              </Button>
            </footer>
          </div>
        </PanelScrollBody>
      </Panel>
    </>
  );
}
