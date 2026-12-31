import { useTranslation } from "react-i18next";
import { battleStyles, chatStyles } from "../../../game/ai/presets";
import type { ExactProps } from "../../../shared/exactProps";
import { text } from "../../../shared/i18n/translator";
import type { SettingsState } from "../useSettings";
import { SettingChoice } from "./SettingChoice";

export type ProfileProps = Pick<SettingsState, "llmProfile" | "setLlmProfile">;

export function BattleStyle<P>({
  llmProfile,
  setLlmProfile,
}: ExactProps<ProfileProps, P>) {
  const { t } = useTranslation();
  const { battleStyle, customBattleStyle } = llmProfile;

  const prompt =
    battleStyle === "custom" ? customBattleStyle : battleStyles[battleStyle];
  return (
    <>
      <div data-fields="">
        <span>{text(t, "app.settings.llm.stylePreset.label")}</span>
        <SettingChoice
          name="battleStyle"
          label={text(t, "app.settings.llm.stylePreset.label")}
          value={battleStyle}
          format={(key) => text(t, `app.settings.llm.${key}.option`)}
          onChange={(battleStyle) => setLlmProfile({ battleStyle })}
        />
      </div>
      <strong data-caption="">
        {text(t, "app.settings.llm.battlePrompt.label")}
      </strong>
      <textarea
        rows={8}
        aria-label={text(t, "app.settings.llm.battlePrompt.label")}
        value={prompt}
        readOnly={battleStyle !== "custom"}
        placeholder={text(t, "app.settings.llm.battlePlaceholder.placeholder")}
        onChange={(e) => setLlmProfile({ customBattleStyle: e.target.value })}
      />
      {battleStyle !== "custom" && (
        <button
          type="button"
          onClick={() =>
            setLlmProfile({ battleStyle: "custom", customBattleStyle: prompt })
          }
        >
          {text(t, "app.settings.llm.editCopy.action")}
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
        <span>{text(t, "app.settings.llm.stylePreset.label")}</span>
        <SettingChoice
          name="chatStyle"
          label={text(t, "app.settings.llm.stylePreset.label")}
          value={chatStyle}
          format={(key) => text(t, `app.settings.llm.${key}.option`)}
          onChange={(chatStyle) => setLlmProfile({ chatStyle })}
        />
      </div>
      <strong data-caption="">
        {text(t, "app.settings.llm.chatPrompt.label")}
      </strong>
      <textarea
        rows={8}
        aria-label={text(t, "app.settings.llm.chatPrompt.label")}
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
          {text(t, "app.settings.llm.editCopy.action")}
        </button>
      )}
    </>
  );
}
