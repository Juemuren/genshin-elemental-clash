import { useId } from "react";
import { useTranslation } from "react-i18next";
import { text } from "../../shared/i18n/translator";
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
    text(
      t,
      shuffle
        ? "setup.seat.order.random.option"
        : "setup.seat.order.fixed.option",
    );
  if (!change) return <div>{label(random)}</div>;
  return (
    <S.SeatOrder
      role="radiogroup"
      aria-label={text(t, "setup.seat.order.label")}
    >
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
