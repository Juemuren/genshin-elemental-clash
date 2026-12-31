import { ArrowLeftRight, UserRound, UserRoundMinus } from "lucide-react";
import { type ComponentProps, type ReactNode, useId } from "react";
import { useTranslation } from "react-i18next";
import { botLabels } from "../../game/messages";
import type { BotType } from "../../game/room";
import { text } from "../../shared/i18n/translator";
import { IconButton } from "../../shared/ui/Button";
import { BotPicker } from "./BotPicker";
import * as S from "./styles";

export function LocalSeats({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <S.RoomSeats
      data-local=""
      data-region="seats"
      aria-label={text(t, "setup.seats.label")}
    >
      {children}
    </S.RoomSeats>
  );
}

export function RoomSeat({
  number,
  occupant,
  bot = "idleBot",
  children,
  name,
  detail,
  onMove,
  current,
}: {
  number: number | undefined;
  occupant: "player" | "bot" | "empty";
  bot?: BotType;
  children?: ReactNode;
  name?: ReactNode;
  detail?: ReactNode;
  onMove?: () => void;
  current?: boolean;
}) {
  const { t } = useTranslation();
  const title = useId();
  const occupantLabel = () => {
    if (occupant === "player") {
      return "setup.controller.player.name";
    }
    if (occupant === "bot") {
      return botLabels[bot];
    }
    return "setup.seat.empty.label";
  };
  return (
    <S.RoomSeat
      aria-labelledby={title}
      data-occupant={occupant}
      aria-current={current}
    >
      <span>
        <span id={number === undefined ? undefined : title}>
          {number !== undefined &&
            text(t, "match.fighter.seatNumber.label", { seat: number })}
          {detail}
        </span>
        {onMove && (
          <IconButton
            icon={ArrowLeftRight}
            label={text(
              t,
              occupant === "bot"
                ? "setup.seat.swap.action"
                : "multiplayer.room.seat.move.action",
            )}
            onClick={onMove}
          />
        )}
      </span>
      <strong id={number === undefined ? title : undefined}>
        {name ?? text(t, occupantLabel())}
      </strong>
      {children}
    </S.RoomSeat>
  );
}

// 本地座位只接收操作，统一在这里生成按钮，调用方不能单独改变尺寸。
type LocalSeatProps = ComponentProps<typeof RoomSeat> & {
  mode: string;
  onController?: (bot?: BotType) => void;
  onChooseCharacter?: () => void;
  onChangeBot?: (bot: BotType) => void;
  onRemoveBot?: () => void;
};

export function LocalSeat({
  mode,
  onController,
  children,
  onChooseCharacter,
  onChangeBot,
  onRemoveBot,
  ...seat
}: LocalSeatProps) {
  const { t } = useTranslation();
  return (
    <RoomSeat {...seat}>
      <S.SeatActions>
        {onController && (
          <BotPicker
            mode={mode}
            label="changeController"
            current={seat.bot}
            onPick={onController}
            onPlayer={() => onController()}
          />
        )}
        {onChangeBot && (
          <BotPicker
            mode={mode}
            label={seat.bot ? "changeBot" : "addBot"}
            current={seat.bot}
            onPick={onChangeBot}
          />
        )}
        {onRemoveBot && (
          <S.SeatButton type="button" onClick={onRemoveBot}>
            <UserRoundMinus aria-hidden="true" />
            {text(t, "setup.bot.remove.action")}
            <span data-key-slot="" />
          </S.SeatButton>
        )}
        {onChooseCharacter && (
          <S.SeatButton
            type="button"
            aria-haspopup="dialog"
            onClick={onChooseCharacter}
          >
            <UserRound aria-hidden="true" />
            {text(t, "setup.character.choose.title")}
            <span data-key-slot="" />
          </S.SeatButton>
        )}
      </S.SeatActions>
      {children}
    </RoomSeat>
  );
}
