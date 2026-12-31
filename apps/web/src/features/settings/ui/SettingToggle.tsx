import { SlidersHorizontal } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../../game/messages";
import type { ExactProps } from "../../../shared/exactProps";
import { spacing } from "../../../shared/styles/tokens";
import { ButtonIcon } from "../../../shared/ui/Button";
import { HelpTip } from "../../../shared/ui/HelpTip";

type Props = {
  enabled: boolean;
  onChange: (value: boolean) => void;
} & (
  | { setting: "autoSelectTarget"; configure?: never }
  | { setting: "llm" | "mcts" | "boss"; configure: () => void }
);

const group = { display: "flex", alignItems: "center", gap: spacing.sm };

export function SettingToggle<P>({
  setting,
  enabled,
  onChange,
  configure,
}: ExactProps<Props, P>) {
  const { t } = useTranslation();
  const id = useId();
  const hintId = useId();
  const auto = setting === "autoSelectTarget";
  const label = auto
    ? copy(t, "settings.autoSelectTarget")
    : copy(t, `settings.${setting}.name`);
  return (
    <div>
      <span css={group}>
        <label htmlFor={id}>{label}</label>
        <HelpTip
          id={hintId}
          label={
            auto
              ? copy(t, "settings.autoSelectTargetHelp")
              : copy(t, "settings.help", { label })
          }
          text={
            auto
              ? copy(t, "settings.autoSelectTargetHint")
              : copy(t, `settings.${setting}.hint`)
          }
        />
      </span>
      <span css={group}>
        {setting !== "autoSelectTarget" && (
          <button
            type="button"
            aria-label={copy(t, `settings.${setting}.configure`)}
            aria-haspopup="dialog"
            disabled={!enabled}
            onClick={configure}
          >
            <ButtonIcon icon={SlidersHorizontal} size="inline" />
            {copy(t, "settings.configure")}
          </button>
        )}
        <input
          type="checkbox"
          id={id}
          aria-describedby={auto ? hintId : undefined}
          checked={enabled}
          onChange={(event) => onChange(event.target.checked)}
        />
      </span>
    </div>
  );
}
