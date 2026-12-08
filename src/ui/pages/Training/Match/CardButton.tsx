import { useTranslation } from "react-i18next";
import type { Card } from "../../../../engine/types";
import { cardFace, copy, entity } from "../../../i18n";
import { suitAppearance } from "../../../presentation/suit-appearance";
import * as S from "./styles";

export function CardFace({ card, price }: { card: Card; price?: number }) {
  const { t } = useTranslation();
  if (!card.kind) return <strong>{copy(t, "faceDownCard")}</strong>;
  const appearance = suitAppearance(card.suit);
  return (
    <>
      <S.CardTop style={appearance.style}>
        <S.FaceValue>{cardFace(t, card)}</S.FaceValue>
        {price !== undefined && <span>{copy(t, "cardPrice", { price })}</span>}
      </S.CardTop>
      <S.CardSymbol aria-hidden="true" style={appearance.style}>
        {appearance.symbol}
      </S.CardSymbol>
      <strong>{entity(t, "cards", card.kind, "name")}</strong>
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
  inspect,
  showDetails,
}: {
  card: Card;
  price?: number;
  onClick: () => void;
  index: number;
  enabled: boolean;
  selected: boolean;
  inspect: boolean;
  showDetails: (text?: string, pinned?: boolean) => void;
}) {
  const { t } = useTranslation();
  const details = card.kind
    ? `${entity(t, "cards", card.kind, "name")}\n${entity(t, "cards", card.kind, "description")}`
    : copy(t, "faceDownCard");
  return (
    <S.PlayCard
      type="button"
      aria-disabled={!enabled && !inspect}
      aria-pressed={selected || index >= 0}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") showDetails(details);
      }}
      onPointerLeave={() => showDetails()}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) showDetails(details);
      }}
      onBlur={() => showDetails()}
      onContextMenu={(event) => {
        event.preventDefault();
        showDetails(details, true);
      }}
      onClick={() => {
        if (inspect) showDetails(details, true);
        else if (enabled) onClick();
      }}
    >
      <CardFace card={card} price={price} />
      {index >= 0 && <S.PickIndex>{index + 1}</S.PickIndex>}
    </S.PlayCard>
  );
}
