import { css } from "@emotion/react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../../game/messages";
import { searchDefaults } from "../../../game/preferences";
import type { ExactProps } from "../../../shared/exactProps";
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
  const title = copy(t, "settings.mcts.title");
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
            label={copy(t, "common.close")}
            onClick={() => dialog.current?.close()}
          />
        </PanelHeader>
        <PanelScrollBody>
          <div css={fields}>
            {(["depth", "iterations", "seconds", "exploration"] as const).map(
              (key) => {
                const label = copy(t, `settings.mcts.${key}`);
                return (
                  <div key={key} css={{ display: "contents" }}>
                    <span>{label}</span>
                    <HelpTip
                      label={copy(t, "settings.help", { label })}
                      text={copy(t, `settings.mcts.${key}Hint`)}
                    />
                    <SettingChoice
                      name={key}
                      placement="anchor"
                      label={label}
                      value={mctsProfile[key]}
                      format={(value) =>
                        key === "seconds"
                          ? copy(t, "settings.bots.seconds", { seconds: value })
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
                {copy(t, "settings.mcts.reset")}
              </Button>
            </footer>
          </div>
        </PanelScrollBody>
      </Panel>
    </>
  );
}
