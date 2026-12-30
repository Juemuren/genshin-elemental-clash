import { css } from "@emotion/react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { searchDefaults } from "../../../application/settings";
import type { ExactProps } from "../../exactProps";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { spacing } from "../../styles/tokens";
import { Button, CloseButton } from "../Button";
import { HelpTip } from "../HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../Panel";
import { ConfigurableSetting } from "./ConfigurableSetting";
import { SettingChoice } from "./SettingChoice";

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
  const title = copy(t, "mcts.title");
  return (
    <>
      <ConfigurableSetting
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
                const label = copy(t, `mcts.${key}`);
                return (
                  <div key={key} css={{ display: "contents" }}>
                    <span>{label}</span>
                    <HelpTip
                      label={copy(t, "settings.help", { label })}
                      text={copy(t, `mcts.${key}Hint`)}
                    />
                    <SettingChoice
                      name={key}
                      placement="anchor"
                      label={label}
                      value={mctsProfile[key]}
                      format={(value) =>
                        key === "seconds"
                          ? copy(t, "bots.seconds", { seconds: value })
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
                {copy(t, "mcts.reset")}
              </Button>
            </footer>
          </div>
        </PanelScrollBody>
      </Panel>
    </>
  );
}
