import { SlidersHorizontal } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { ExactProps } from "../../exactProps";
import { copy } from "../../i18n";
import { ButtonIcon } from "../Button";
import { HelpTip } from "../HelpTip";

interface Props {
  setting: "llm" | "mcts" | "boss";
  enabled: boolean;
  onChange: (value: boolean) => void;
  configure: () => void;
}

export function ConfigurableSetting<P>({
  setting,
  enabled,
  onChange,
  configure,
}: ExactProps<Props, P>) {
  const { t } = useTranslation();
  const id = useId();
  const label = copy(t, `${setting}.name`);
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <HelpTip
        label={copy(t, "settings.help", { label })}
        text={copy(t, `${setting}.hint`)}
      />
      <button
        type="button"
        css={{ marginInlineStart: "auto" }}
        aria-label={copy(t, `${setting}.configure`)}
        aria-haspopup="dialog"
        disabled={!enabled}
        onClick={configure}
      >
        <ButtonIcon icon={SlidersHorizontal} size="inline" />
        {copy(t, "settings.configure")}
      </button>
      <input
        type="checkbox"
        id={id}
        checked={enabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </div>
  );
}
