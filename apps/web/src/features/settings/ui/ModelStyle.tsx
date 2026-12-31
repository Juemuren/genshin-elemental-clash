import { useTranslation } from "react-i18next";
import { battleStyles, chatStyles } from "../../../game/ai/presets";
import { copy } from "../../../game/messages";
import type { ExactProps } from "../../../shared/exactProps";
import type { SettingsState } from "../useSettings";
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
        <span>{copy(t, "settings.llm.stylePreset")}</span>
        <SettingChoice
          name="battleStyle"
          label={copy(t, "settings.llm.stylePreset")}
          value={battleStyle}
          format={(key) => copy(t, `settings.llm.${key}`)}
          onChange={(battleStyle) => setLlmProfile({ battleStyle })}
        />
      </div>
      <strong data-caption="">{copy(t, "settings.llm.battlePrompt")}</strong>
      <textarea
        rows={8}
        aria-label={copy(t, "settings.llm.battlePrompt")}
        value={text}
        readOnly={battleStyle !== "custom"}
        placeholder={copy(t, "settings.llm.battlePlaceholder")}
        onChange={(e) => setLlmProfile({ customBattleStyle: e.target.value })}
      />
      {battleStyle !== "custom" && (
        <button
          type="button"
          onClick={() =>
            setLlmProfile({ battleStyle: "custom", customBattleStyle: text })
          }
        >
          {copy(t, "settings.llm.editCopy")}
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
        <span>{copy(t, "settings.llm.stylePreset")}</span>
        <SettingChoice
          name="chatStyle"
          label={copy(t, "settings.llm.stylePreset")}
          value={chatStyle}
          format={(key) => copy(t, `settings.llm.${key}`)}
          onChange={(chatStyle) => setLlmProfile({ chatStyle })}
        />
      </div>
      <strong data-caption="">{copy(t, "settings.llm.chatPrompt")}</strong>
      <textarea
        rows={8}
        aria-label={copy(t, "settings.llm.chatPrompt")}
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
          {copy(t, "settings.llm.editCopy")}
        </button>
      )}
    </>
  );
}
