import { useTranslation } from "react-i18next";
import { battleStyles, chatStyles } from "../../../application/ai/presets";
import type { ExactProps } from "../../exactProps";
import type { SettingsState } from "../../hooks/useSettings";
import { copy } from "../../i18n";
import { SettingChoice } from "./SettingChoice";

export type ProfileProps = Pick<SettingsState, "llmProfile" | "setLlmProfile">;

export function BattleStyle<P>({
  llmProfile,
  setLlmProfile,
}: ExactProps<ProfileProps, P>) {
  const { t } = useTranslation();
  const { battleStyle, customBattleStyle } = llmProfile;

  const text =
    battleStyle === "custom" ? customBattleStyle : battleStyles[battleStyle];
  return (
    <>
      <div data-fields="">
        <span>{copy(t, "llm.stylePreset")}</span>
        <SettingChoice
          name="battleStyle"
          label={copy(t, "llm.stylePreset")}
          value={battleStyle}
          format={(key) => copy(t, `llm.${key}`)}
          onChange={(battleStyle) => setLlmProfile({ battleStyle })}
        />
      </div>
      <strong data-caption="">{copy(t, "llm.battlePrompt")}</strong>
      <textarea
        rows={8}
        aria-label={copy(t, "llm.battlePrompt")}
        value={text}
        readOnly={battleStyle !== "custom"}
        placeholder={copy(t, "llm.battlePlaceholder")}
        onChange={(e) => setLlmProfile({ customBattleStyle: e.target.value })}
      />
      {battleStyle !== "custom" && (
        <button
          type="button"
          onClick={() =>
            setLlmProfile({ battleStyle: "custom", customBattleStyle: text })
          }
        >
          {copy(t, "llm.editCopy")}
        </button>
      )}
    </>
  );
}

export function ChatStyle<P>({
  llmProfile,
  setLlmProfile,
}: ExactProps<ProfileProps, P>) {
  const { t } = useTranslation();
  const { chatStyle, customChatStyle } = llmProfile;
  const chatText =
    chatStyle === "custom" ? customChatStyle : chatStyles[chatStyle];
  return (
    <>
      {" "}
      <div data-fields="">
        <span>{copy(t, "llm.stylePreset")}</span>
        <SettingChoice
          name="chatStyle"
          label={copy(t, "llm.stylePreset")}
          value={chatStyle}
          format={(key) => copy(t, `llm.${key}`)}
          onChange={(chatStyle) => setLlmProfile({ chatStyle })}
        />
      </div>
      <strong data-caption="">{copy(t, "llm.chatPrompt")}</strong>
      <textarea
        rows={8}
        aria-label={copy(t, "llm.chatPrompt")}
        readOnly={chatStyle !== "custom"}
        value={chatText}
        onChange={(event) =>
          setLlmProfile({ customChatStyle: event.target.value })
        }
      />
      {chatStyle !== "custom" && (
        <button
          type="button"
          onClick={() =>
            setLlmProfile({ chatStyle: "custom", customChatStyle: chatText })
          }
        >
          {copy(t, "llm.editCopy")}
        </button>
      )}
    </>
  );
}
