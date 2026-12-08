import { useId } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../i18n";
import * as S from "./styles";

export function RoomSeat({
  number,
  occupant,
  onChange,
}: {
  number: number;
  occupant: "player" | "bot" | "empty";
  onChange?: () => void;
}) {
  const { t } = useTranslation();
  const title = useId();
  return (
    <S.RoomSeat aria-labelledby={title} data-occupant={occupant}>
      <span id={title}>{copy(t, "seatNumber", { seat: number })}</span>
      <strong>
        {copy(
          t,
          occupant === "player"
            ? "localSeat"
            : occupant === "bot"
              ? "idleBot"
              : "emptyRoomSeat",
        )}
      </strong>
      {onChange && (
        <button type="button" onClick={onChange}>
          {copy(t, occupant === "empty" ? "addIdleBot" : "removeIdleBot")}
        </button>
      )}
    </S.RoomSeat>
  );
}
