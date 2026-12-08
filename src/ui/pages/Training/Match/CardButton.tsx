import { useTranslation } from "react-i18next";
import type { Card } from "../../../../engine/types";
import { cardFace, copy, entity } from "../../../i18n";
import { suitAppearance } from "../../../presentation/suit-appearance";
import * as S from "./styles";

export function CardButton({
  card,
  price,
  onClick,
  index,
  enabled,
  selected,
}: {
  card: Card;
  price?: number;
  onClick: () => void;
  index: number;
  enabled: boolean;
  selected: boolean;
}) {
  const { t } = useTranslation();
  if (!card.kind)
    return (
      <S.PlayCard
        type="button"
        onClick={onClick}
        disabled={!enabled}
        aria-pressed={selected || index >= 0}
      >
        <strong>{copy(t, "faceDownCard")}</strong>
        {index >= 0 && <S.PickIndex>{index + 1}</S.PickIndex>}
      </S.PlayCard>
    );
  const appearance = suitAppearance(card.suit);
  return (
    <S.PlayCard
      type="button"
      style={appearance.style}
      disabled={!enabled}
      aria-pressed={selected || index >= 0}
      onClick={onClick}
    >
      <S.CardTop>
        <S.FaceValue>{cardFace(t, card)}</S.FaceValue>
        {price !== undefined && <span>{copy(t, "cardPrice", { price })}</span>}
      </S.CardTop>
      <S.CardSymbol aria-hidden="true">{appearance.symbol}</S.CardSymbol>
      <strong>{entity(t, "cards", card.kind, "name")}</strong>
      <small>{entity(t, "cards", card.kind, "description")}</small>
      {index >= 0 && <S.PickIndex>{index + 1}</S.PickIndex>}
    </S.PlayCard>
  );
}
