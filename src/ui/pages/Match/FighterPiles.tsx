import { useTranslation } from "react-i18next";
import type { Fighter } from "../../../engine/types";
import { cardFace, copy, entity } from "../../i18n";
import { cardDetails } from "./CardButton";
import * as S from "./styles";
import type { DetailBinding } from "./useDetails";

export function FighterPiles({
  piles,
  zone,
  inspect,
}: {
  piles: Fighter["piles"];
  zone: "judgment" | "above" | "other";
  inspect: DetailBinding;
}) {
  const { t } = useTranslation();
  const { 装备区: equipment = [], 判定区: judgments = [], ...above } = piles;
  const zones = {
    judgment: judgments.map((card) => ({
      key: card.id,
      cards: [card],
      icon: "◇",
    })),
    above: Object.entries(above)
      .filter(([, cards]) => cards.length)
      .map(([name, cards]) => ({
        key: name,
        cards,
        icon: `${name}[${cards.length}]`,
      })),
    other: [
      ...equipment.map((card) => ({ key: card.id, cards: [card], icon: "⚔" })),
      ...judgments.map((card) => ({ key: card.id, cards: [card], icon: "◇" })),
    ],
  };
  if (!zones[zone].length) return null;
  return (
    <S.Zone
      aria-label={copy(
        t,
        (
          {
            judgment: "zone.judgment",
            above: "zone.aboveCharacter",
            other: "zone.equipment",
          } as const
        )[zone],
      )}
    >
      {zones[zone].map(({ key, cards, icon }) => {
        const names = cards.map((card) =>
          card.kind
            ? entity(t, "cards", card.kind, "name")
            : copy(t, "card.faceDownCard"),
        );
        const details =
          zone !== "above"
            ? cardDetails(t, cards[0].kind, cards[0])
            : cards
                .map((card, index) =>
                  card.kind
                    ? `${cardFace(t, card)} ${names[index]}\n${entity(t, "cards", card.kind, "description")}`
                    : names[index],
                )
                .join("\n\n");
        return (
          <S.ZoneCard
            type="button"
            key={key}
            aria-label={zone === "above" ? icon : names[0]}
            {...inspect(details)}
          >
            {icon === "◇" ? `◇${names[0].slice(0, 1)}` : icon || names[0]}
          </S.ZoneCard>
        );
      })}
    </S.Zone>
  );
}
