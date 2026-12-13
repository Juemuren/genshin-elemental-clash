import { type ReactNode, useId } from "react";
import { useTranslation } from "react-i18next";
import type { BotType } from "../../../application/room";
import { copy } from "../../i18n";
import * as S from "./styles";

export function RoomSeat({
  number,
  occupant,
  bot = "idleBot",
  children,
}: {
  number: number;
  occupant: "player" | "bot" | "empty";
  bot?: BotType;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const title = useId();
  return (
    <S.RoomSeat aria-labelledby={title} data-occupant={occupant}>
      <span id={title}>{copy(t, "fighter.seatNumber", { seat: number })}</span>
      <strong>
        {copy(
          t,
          occupant === "player"
            ? "fighter.localSeat"
            : occupant === "bot"
              ? `lobby.${bot}`
              : "lobby.emptyRoomSeat",
        )}
      </strong>
      {children}
    </S.RoomSeat>
  );
}
