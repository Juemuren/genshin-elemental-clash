import { SlidersHorizontal } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { ExactProps } from "../../exactProps";
import { copy } from "../../i18n";
import { ButtonIcon } from "../Button";
import { HelpTip } from "../HelpTip";

interface Props {
  strategy: "llm" | "mcts";
  enabled: boolean;
  onChange: (value: boolean) => void;
  configure: () => void;
}

export function BotSetting<P>({
  strategy,
  enabled,
  onChange,
  configure,
}: ExactProps<Props, P>) {
  const { t } = useTranslation();
  const id = useId();
  const label = copy(t, `${strategy}.name`);
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <HelpTip
        label={copy(t, "bots.help", { label })}
        text={copy(t, `${strategy}.hint`)}
      />
      <button
        type="button"
        css={{ marginInlineStart: "auto" }}
        aria-label={copy(t, `${strategy}.configure`)}
        aria-haspopup="dialog"
        disabled={!enabled}
        onClick={configure}
      >
        <ButtonIcon icon={SlidersHorizontal} size="inline" />
        {copy(t, "bots.configure")}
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
