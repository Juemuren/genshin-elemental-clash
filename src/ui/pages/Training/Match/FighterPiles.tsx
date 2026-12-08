import { useTranslation } from "react-i18next";
import type { Fighter } from "../../../../engine/types";
import { cardFace, copy, entity } from "../../../i18n";
import * as S from "./styles";

export function FighterPiles({ piles }: { piles: Fighter["piles"] }) {
  const { t } = useTranslation();
  const { 装备区: equipment = [], 判定区: judgments = [], ...above } = piles;
  const zones = [
    { label: "equipmentZone", groups: [{ cards: equipment }] },
    { label: "judgmentZone", groups: [{ cards: judgments }] },
    {
      label: "aboveCharacter",
      groups: Object.entries(above).map(([name, cards]) => ({ name, cards })),
    },
  ] as const;

  return zones.map(({ label, groups }) => {
    const count = groups.reduce((total, { cards }) => total + cards.length, 0);
    return (
      <S.FighterPile key={label}>
        <summary>
          {copy(t, "pileSummary", { zone: copy(t, label), count })}
        </summary>
        {count === 0 && <p>{copy(t, "emptyPile")}</p>}
        {groups.map((group) =>
          group.cards.length > 0 ? (
            <div key={"name" in group ? group.name : label}>
              {"name" in group && <strong>{group.name}</strong>}
              <ul>
                {group.cards.map((card) => {
                  if (!card.kind)
                    return <li key={card.id}>{copy(t, "faceDownCard")}</li>;
                  const description = entity(
                    t,
                    "cards",
                    card.kind,
                    "description",
                  );
                  return (
                    <li key={card.id}>
                      <strong>
                        {copy(t, "namedFace", {
                          face: cardFace(t, card, true),
                          name: entity(t, "cards", card.kind, "name"),
                        })}
                      </strong>
                      {description && <small>{description}</small>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null,
        )}
      </S.FighterPile>
    );
  });
}
