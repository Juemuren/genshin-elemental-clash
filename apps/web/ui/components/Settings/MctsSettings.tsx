import { css } from "@emotion/react";
import { SlidersHorizontal } from "lucide-react";
import { useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { searchDefaults } from "../../../application/settings";
import type { ExactProps } from "../../exactProps";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { spacing } from "../../styles/tokens";
import { Button, ButtonIcon, CloseButton } from "../Button";
import { HelpTip } from "../HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../Panel";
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
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = copy(t, "mcts.title");
  return (
    <>
      <div>
        <label htmlFor={id}>{copy(t, "mcts.name")}</label>
        <button
          type="button"
          aria-label={copy(t, "mcts.configure")}
          aria-haspopup="dialog"
          disabled={!mctsBot}
          onClick={() => dialog.current?.showModal()}
        >
          <ButtonIcon icon={SlidersHorizontal} size="inline" />
          {copy(t, "ai.configure")}
        </button>
        <input
          type="checkbox"
          id={id}
          checked={mctsBot}
          onChange={(event) => setMctsBot(event.target.checked)}
        />
      </div>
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
                      label={copy(t, "mcts.help", { label })}
                      text={copy(t, `mcts.${key}Hint`)}
                    />
                    <SettingChoice
                      name={key}
                      placement="anchor"
                      label={label}
                      value={mctsProfile[key]}
                      format={(value) =>
                        key === "seconds"
                          ? copy(t, "ai.seconds", { seconds: value })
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
