import { type ReactNode, useId } from "react";
import { useTranslation } from "react-i18next";
import type { BotType } from "../../../application/room";
import { botLabels, copy } from "../../i18n";
import * as S from "./styles";

export function RoomSeat({
  number,
  occupant,
  bot = "idleBot",
  children,
  name,
  detail,
  current,
}: {
  number: number | undefined;
  occupant: "player" | "bot" | "empty";
  bot?: BotType;
  children?: ReactNode;
  name?: ReactNode;
  detail?: ReactNode;
  current?: boolean;
}) {
  const { t } = useTranslation();
  const title = useId();
  const occupantLabel = () => {
    if (occupant === "player") {
      return "fighter.localSeat";
    }
    if (occupant === "bot") {
      return botLabels[bot];
    }
    return "lobby.emptyRoomSeat";
  };
  return (
    <S.RoomSeat
      aria-labelledby={title}
      data-occupant={occupant}
      aria-current={current}
    >
      <span id={number === undefined ? undefined : title}>
        {number !== undefined &&
          copy(t, "fighter.seatNumber", { seat: number })}
        {detail}
      </span>
      <strong id={number === undefined ? title : undefined}>
        {name ?? copy(t, occupantLabel())}
      </strong>
      {children}
    </S.RoomSeat>
  );
}
