import { cards } from "@gec/content/cards";
import { type Card, isKnownCard, type PreviewCard } from "@gec/engine/types";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import cardBack from "../../../../../../assets/card-back.svg";
import { cardFace, entity } from "../../../game/messages";
import { suitAppearance } from "../../../game/presentation/suit-appearance";
import { text } from "../../../shared/i18n/translator";
import { SuitText } from "../SuitText";
import * as S from "../styles";
import type { DetailBinding } from "../useDetails";

export function cardMetric(t: TFunction, kind: string, cost?: number) {
  const template = cards[kind]?.template;
  if (!template) return;
  if ("攻击范围" in template)
    return text(t, "card.range.label", { range: template.攻击范围 });
  if ("费用" in template) {
    const value = cost ?? template.费用;
    return value === "x"
      ? text(t, "card.cost.variable.label")
      : text(t, "card.cost.label", { cost: value });
  }
}

function CardCategory({ kind }: { kind: string }) {
  const { t } = useTranslation();
  const template = cards[kind]?.template;
  if (!template) return null;
  return (
    <>
      {entity(t, "cardTypeLabels", template.类型)}/
      {entity(t, "cardTypeLabels", template.子类型)}
    </>
  );
}

export function cardDetails(
  t: TFunction,
  kind: string,
  card?: Card,
  cost?: number,
) {
  if (!cards[kind]) return text(t, "card.faceDown.name");
  const metric = cardMetric(t, kind, cost);
  return {
    header: (
      <S.CardDetailHeader>
        <strong>{entity(t, "cards", kind, "name")}</strong>
        <small>
          <CardCategory kind={kind} />
        </small>
        {metric && <b>{metric}</b>}
        {card && (
          <span>
            <SuitText>{cardFace(t, card)}</SuitText>
          </span>
        )}
      </S.CardDetailHeader>
    ),
    text: entity(t, "cards", kind, "description"),
  };
}

export function CardFace({ card, cost }: { card: PreviewCard; cost?: number }) {
  const { t } = useTranslation();
  if (!isKnownCard(card))
    return <S.CardBack src={cardBack} alt={text(t, "card.faceDown.name")} />;
  const template = cards[card.kind]?.template;
  const metric = cardMetric(t, card.kind, cost);
  const appearance = suitAppearance(card.suit);
  return (
    <>
      <S.CardTop>
        <span style={appearance.style}>{cardFace(t, card)}</span>
        {metric && <span>{metric}</span>}
      </S.CardTop>
      <strong>{entity(t, "cards", card.kind, "name")}</strong>
      {template && (
        <S.CardType>
          <CardCategory kind={card.kind} />
        </S.CardType>
      )}
    </>
  );
}

export function CardButton({
  card,
  cost,
  onClick,
  index,
  enabled,
  selected,
  insert,
  showDetails,
}: {
  card: PreviewCard;
  cost?: number;
  onClick: () => void;
  index: number;
  enabled: boolean;
  selected: boolean;
  insert?: () => void;
  showDetails: DetailBinding;
}) {
  const { t } = useTranslation();
  const details = isKnownCard(card)
    ? cardDetails(t, card.kind, card, cost)
    : text(t, "card.faceDown.name");
  return (
    <S.PlayCard
      data-nav-id={card.id}
      type="button"
      aria-disabled={!enabled}
      aria-pressed={selected || index >= 0}
      {...showDetails(details, false, insert)}
      onClick={enabled ? onClick : undefined}
    >
      <CardFace card={card} cost={cost} />
      {index >= 0 && <S.PickIndex>{index + 1}</S.PickIndex>}
    </S.PlayCard>
  );
}
