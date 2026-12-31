import { Bot, UserRoundCog, Users } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { llmRuntime } from "../../game/ai/llm-runtime";
import { searchSettings } from "../../game/ai/search-runtime";
import { botLabels } from "../../game/messages";
import { availableBot, type BotType, botTypes } from "../../game/room";
import { text } from "../../shared/i18n/translator";
import { ChoiceContent } from "../../shared/ui/Choice";
import * as S from "./styles";

const actionLabels = {
  changeController: "setup.controller.change.action",
  addBot: "setup.bot.add.action",
  changeBot: "setup.bot.change.action",
  fillBots: "setup.bot.fill.action",
} as const;

export function BotPicker({
  mode,
  label,
  current,
  disabled,
  onPick,
  onPlayer,
}: {
  mode: string;
  label: keyof typeof actionLabels;
  onPlayer?: () => void;
  current?: BotType;
  disabled?: boolean;
  onPick: (bot: BotType) => void;
}) {
  const { t } = useTranslation();
  const mcts = useStore(searchSettings, (s) => s.enabled);
  const ready = useStore(llmRuntime.state, (s) => s.kind === "ready");
  const id = useId();
  const Icon = {
    changeController: UserRoundCog,
    addBot: Bot,
    changeBot: Bot,
    fillBots: Users,
  }[label];
  return (
    <>
      <S.SeatButton type="button" disabled={disabled} popoverTarget={id}>
        <Icon aria-hidden="true" />
        {text(t, actionLabels[label])}
        <span data-key-slot="" />
      </S.SeatButton>
      <S.BotChoices
        popover="auto"
        id={id}
        role="group"
        aria-label={text(t, actionLabels[label])}
      >
        {onPlayer && (
          <S.SeatButton
            aria-current={!current || undefined}
            type="button"
            popoverTarget={id}
            popoverTargetAction="hide"
            onClick={onPlayer}
          >
            <ChoiceContent
              text={text(t, "setup.controller.player.name")}
              selected={!current}
            />
          </S.SeatButton>
        )}
        {botTypes
          .filter((bot) => availableBot(bot, mode, ready, mcts))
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
                text={text(t, botLabels[bot])}
                selected={current === bot}
              />
            </S.SeatButton>
          ))}
      </S.BotChoices>
    </>
  );
}
