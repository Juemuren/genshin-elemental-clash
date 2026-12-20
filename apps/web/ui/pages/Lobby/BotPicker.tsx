import { Bot, Users } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { type BotType, botTypes } from "../../../application/room";
import { Button, ButtonIcon } from "../../components/Button";
import { ChoiceContent } from "../../components/Choice";
import { botLabels, copy } from "../../i18n";
import * as S from "./styles";

const actionLabels = {
  addBot: "lobby.addBot",
  changeBot: "lobby.changeBot",
  fillBots: "lobby.fillBots",
} as const;

export function BotPicker({
  label,
  current,
  disabled,
  onPick,
}: {
  label: "addBot" | "fillBots" | "changeBot";
  current?: BotType;
  disabled?: boolean;
  onPick: (bot: BotType) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <>
      <Button type="button" disabled={disabled} popoverTarget={id}>
        <ButtonIcon icon={label === "fillBots" ? Users : Bot} />
        {copy(t, actionLabels[label])}
      </Button>
      <S.BotChoices
        popover="auto"
        id={id}
        role="group"
        aria-label={copy(t, actionLabels[label])}
      >
        {botTypes.map((bot) => (
          <Button
            key={bot}
            aria-current={current === bot || undefined}
            type="button"
            popoverTarget={id}
            popoverTargetAction="hide"
            onClick={() => onPick(bot)}
          >
            <ChoiceContent
              text={copy(t, botLabels[bot])}
              selected={current === bot}
            />
          </Button>
        ))}
      </S.BotChoices>
    </>
  );
}
