import { Bot, Users } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { advanced } from "../../../application/ai/runtime";
import { type BotType, botTypes } from "../../../application/room";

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
  const ready = useStore(advanced.state, (s) => s.kind === "ready");
  const id = useId();
  const Icon = label === "fillBots" ? Users : Bot;
  return (
    <>
      <S.SeatButton type="button" disabled={disabled} popoverTarget={id}>
        <Icon aria-hidden="true" />
        {copy(t, actionLabels[label])}
        <span data-key-slot="" />
      </S.SeatButton>
      <S.BotChoices
        popover="auto"
        id={id}
        role="group"
        aria-label={copy(t, actionLabels[label])}
      >
        {botTypes
          .filter((bot) => bot !== "advancedBot" || ready)
          .map((bot) => (
            <S.SeatButton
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
            </S.SeatButton>
          ))}
      </S.BotChoices>
    </>
  );
}
