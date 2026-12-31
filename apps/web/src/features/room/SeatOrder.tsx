import { useId } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../game/messages";
import * as S from "./styles";

export function SeatOrder({
  random,
  change,
}: {
  random: boolean;
  change?: (random: boolean) => void;
}) {
  const { t } = useTranslation();
  const name = useId();
  const label = (shuffle: boolean) =>
    copy(t, shuffle ? "lobby.randomSeats" : "lobby.fixedSeats");
  if (!change) return <div>{label(random)}</div>;
  return (
    <S.SeatOrder role="radiogroup" aria-label={copy(t, "lobby.seatOrder")}>
      {[false, true].map((shuffle) => (
        <label key={String(shuffle)}>
          <input
            type="radio"
            name={name}
            checked={random === shuffle}
            onChange={() => change(shuffle)}
          />
          {label(shuffle)}
        </label>
      ))}
    </S.SeatOrder>
  );
}
