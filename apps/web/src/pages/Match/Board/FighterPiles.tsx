import type { VisibleSeat } from "@gec/controllers/types";
import { isKnownCard } from "@gec/engine/types";
import { useTranslation } from "react-i18next";
import { entity } from "../../../game/messages";
import { text } from "../../../shared/i18n/translator";
import symbols from "../../../shared/symbols.json";
import { cardDetails } from "../Hand/CardButton";
import * as S from "../styles";
import type { DetailBinding } from "../useDetails";

export function FighterPiles({
  piles,

  inspect,
}: {
  piles: VisibleSeat["fighter"]["piles"];

  inspect: DetailBinding;
}) {
  const { t } = useTranslation();
  const judgments = piles.判定区 ?? [];
  if (!judgments.length) return null;
  return (
    <S.Zone
      data-region="piles"
      aria-label={text(t, "match.zone.judgment.label")}
    >
      {judgments.map((card) => {
        const name = isKnownCard(card)
          ? entity(t, "cards", card.kind, "name")
          : text(t, "card.faceDown.name");
        return (
          <S.ZoneCard
            type="button"
            key={card.id}
            data-zone="judgment"
            aria-label={name}
            {...inspect(
              isKnownCard(card) ? cardDetails(t, card.kind, card) : name,
            )}
          >
            <span aria-hidden="true">{symbols.diamond}</span>
            {name.slice(0, 1)}
          </S.ZoneCard>
        );
      })}
    </S.Zone>
  );
}

export function CharacterPiles({
  piles,
  open,
}: {
  piles: VisibleSeat["fighter"]["piles"];
  open: (name: string) => void;
}) {
  const { t } = useTranslation();
  const { 装备区, 判定区, ...above } = piles;
  const entries = Object.entries(above).filter(([, cards]) => cards.length);
  if (!entries.length) return null;
  return (
    <S.Zone
      data-region="piles"
      aria-label={text(t, "match.zone.aboveCharacter.label")}
    >
      {entries.map(([name, cards]) => (
        <S.ZoneCard
          type="button"
          key={name}
          aria-haspopup="dialog"
          onClick={() => open(name)}
        >
          {name}[{cards.length}]
        </S.ZoneCard>
      ))}
    </S.Zone>
  );
}
