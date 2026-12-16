import { useTranslation } from "react-i18next";
import type { Fighter } from "../../../engine/types";
import { copy, entity } from "../../i18n";
import { cardDetails } from "./CardButton";
import * as S from "./styles";
import type { DetailBinding } from "./useDetails";

export function FighterPiles({
  piles,

  inspect,
}: {
  piles: Fighter["piles"];

  inspect: DetailBinding;
}) {
  const { t } = useTranslation();
  const judgments = piles.判定区 ?? [];
  if (!judgments.length) return null;
  return (
    <S.Zone aria-label={copy(t, "zone.judgment")}>
      {judgments.map((card) => {
        const name = entity(t, "cards", card.kind, "name");
        return (
          <S.ZoneCard
            type="button"
            key={card.id}
            data-zone="judgment"
            aria-label={name}
            {...inspect(cardDetails(t, card.kind, card))}
          >
            <span aria-hidden="true">◇</span>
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
  piles: Fighter["piles"];
  open: (name: string) => void;
}) {
  const { t } = useTranslation();
  const { 装备区, 判定区, ...above } = piles;
  const entries = Object.entries(above).filter(([, cards]) => cards.length);
  if (!entries.length) return null;
  return (
    <S.Zone aria-label={copy(t, "zone.aboveCharacter")}>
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
