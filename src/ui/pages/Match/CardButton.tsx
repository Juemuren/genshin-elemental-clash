import { useTranslation } from "react-i18next";
import cardBack from "../../../../assets/card-back.svg";
import { cards } from "../../../content/cards";
import type { Card } from "../../../engine/types";
import { cardFace, copy, entity } from "../../i18n";
import { suitAppearance } from "../../presentation/suit-appearance";
import { SuitText } from "./SuitText";
import * as S from "./styles";
import type { DetailBinding } from "./useDetails";

function CardCategory({ card }: { card: Card }) {
  const { t } = useTranslation();
  const template = cards[card.kind].template;
  return (
    <>
      {entity(t, "cardTypeLabels", template.类型)}/
      {entity(t, "cardTypeLabels", template.子类型)}
    </>
  );
}

export function CardFace({ card, price }: { card: Card; price?: number }) {
  const { t } = useTranslation();
  if (!card.kind)
    return <S.CardBack src={cardBack} alt={copy(t, "faceDownCard")} />;
  const template = cards[card.kind]?.template;
  const appearance = suitAppearance(card.suit);
  return (
    <>
      <S.CardTop>
        <span style={appearance.style}>{cardFace(t, card)}</span>
        {price !== undefined && <span>{copy(t, "cardPrice", { price })}</span>}
      </S.CardTop>
      <strong>{entity(t, "cards", card.kind, "name")}</strong>
      {template && (
        <S.CardType>
          <CardCategory card={card} />
        </S.CardType>
      )}
    </>
  );
}

export function CardButton({
  card,
  price,
  onClick,
  index,
  enabled,
  selected,
  showDetails,
}: {
  card: Card;
  price?: number;
  onClick: () => void;
  index: number;
  enabled: boolean;
  selected: boolean;
  showDetails: DetailBinding;
}) {
  const { t } = useTranslation();
  const template = cards[card.kind]?.template;
  const details = template
    ? {
        header: (
          <S.CardDetailHeader>
            <strong>{entity(t, "cards", card.kind, "name")}</strong>
            <small>
              <CardCategory card={card} />
            </small>
            <span>
              <SuitText>{cardFace(t, card)}</SuitText>
            </span>
          </S.CardDetailHeader>
        ),
        text: entity(t, "cards", card.kind, "description"),
      }
    : copy(t, "faceDownCard");
  return (
    <S.PlayCard
      type="button"
      aria-disabled={!enabled}
      aria-pressed={selected || index >= 0}
      {...showDetails(details)}
      onClick={enabled ? onClick : undefined}
    >
      <CardFace card={card} price={price} />
      {index >= 0 && <S.PickIndex>{index + 1}</S.PickIndex>}
    </S.PlayCard>
  );
}
