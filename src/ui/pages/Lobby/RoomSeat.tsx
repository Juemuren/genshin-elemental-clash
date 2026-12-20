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
  number: number;
  occupant: "player" | "bot" | "empty";
  bot?: BotType;
  children?: ReactNode;
  name?: ReactNode;
  detail?: ReactNode;
  current?: boolean;
}) {
  const { t } = useTranslation();
  const title = useId();
  return (
    <S.RoomSeat
      aria-labelledby={title}
      data-occupant={occupant}
      aria-current={current}
    >
      <span id={title}>
        {copy(t, "fighter.seatNumber", { seat: number })}
        {detail}
      </span>
      <strong>
        {name ??
          copy(
            t,
            occupant === "player"
              ? "fighter.localSeat"
              : occupant === "bot"
                ? botLabels[bot]
                : "lobby.emptyRoomSeat",
          )}
      </strong>
      {children}
    </S.RoomSeat>
  );
}
