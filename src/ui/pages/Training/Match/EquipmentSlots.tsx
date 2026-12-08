import { useTranslation } from "react-i18next";
import { cards } from "../../../../content/cards";
import { wingSlotCards } from "../../../../engine/core";
import type { Card, Fighter } from "../../../../engine/types";
import { cardFace, copy, entity } from "../../../i18n";
import { suitAppearance } from "../../../presentation/suit-appearance";
import { detailEvents, type ShowDetails } from "./overlay-position";
import * as S from "./styles";

const slots = [
  { type: "武器牌", icon: "⚔", label: "weaponSlot", index: 0 },
  { type: "防具牌", icon: "⬡", label: "armorSlot", index: 0 },
  { type: "翅膀牌", icon: "❯", label: "wingSlot", index: 0 },
  { type: "翅膀牌", icon: "❯", label: "wingSlot", index: 1 },
  { type: "宝物牌", icon: "✧", label: "treasureSlot", index: 0 },
] as const;

export function EquipmentSlots({
  equipment,
  inspect,
  wingSlots,
}: {
  equipment: readonly Card[];
  inspect: ShowDetails;
  wingSlots?: Fighter["wingSlots"];
}) {
  const { t } = useTranslation();
  const wings = wingSlotCards(
    equipment.filter(({ kind }) => cards[kind]?.template.子类型 === "翅膀牌"),
    wingSlots,
  );
  return (
    <S.EquipmentSlots>
      {slots.map(({ type, icon, label, index }) => {
        const card =
          type === "翅膀牌"
            ? wings[index]
            : equipment.find(
                ({ kind }) => cards[kind]?.template.子类型 === type,
              );
        const slot = copy(t, label, { index: index + 1 });
        const key = `${type}-${index}`;
        if (!card)
          return (
            <S.EmptySlot
              key={key}
              aria-label={copy(t, "emptySlot", { slot })}
              title={slot}
            >
              <span aria-hidden="true">{icon}</span>
            </S.EmptySlot>
          );
        const name = entity(t, "cards", card.kind, "name");
        const face = cardFace(t, card, true);
        const text = `${slot} · ${name} ${face}\n${entity(t, "cards", card.kind, "description")}`;
        return (
          <S.FilledSlot
            type="button"
            key={key}
            aria-label={`${slot} · ${name} ${face}`}
            {...detailEvents(text, inspect)}
            onClick={(event) => inspect(text, event.currentTarget, true)}
          >
            <span aria-hidden="true">{icon}</span>
            <strong>{name}</strong>
            <S.FaceValue style={suitAppearance(card.suit).style}>
              {face}
            </S.FaceValue>
          </S.FilledSlot>
        );
      })}
    </S.EquipmentSlots>
  );
}
