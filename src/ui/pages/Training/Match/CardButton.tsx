import { useTranslation } from "react-i18next";
import type { Card } from "../../../../engine/types";
import { cardFace, copy, entity } from "../../../i18n";
import { suitAppearance } from "../../../presentation/suit-appearance";

export function CardButton({
  card,
  price,
  onClick,
  index,
  enabled,
  selected,
}: {
  card: Card;
  price: number;
  onClick: () => void;
  index: number;
  enabled: boolean;
  selected: boolean;
}) {
  const { t } = useTranslation();
  const appearance = suitAppearance(card.suit);
  return (
    <button
      type="button"
      className="play-card"
      style={appearance.style}
      disabled={!enabled}
      aria-pressed={selected || index >= 0}
      onClick={onClick}
    >
      <span className="card-top">
        <span className="card-face-value">{cardFace(t, card)}</span>
        <span>{copy(t, "cardPrice", { price })}</span>
      </span>
      <span className="card-symbol" aria-hidden="true">
        {appearance.symbol}
      </span>
      <strong>{entity(t, "cards", card.kind, "name")}</strong>
      <small>{entity(t, "cards", card.kind, "description")}</small>
      {index >= 0 && <span className="pick-index">{index + 1}</span>}
    </button>
  );
}
