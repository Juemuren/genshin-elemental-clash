import { cards } from "@gec/content/cards";
import { wingSlotCards } from "@gec/engine/core";
import { type Fighter, isKnownCard, type PreviewCard } from "@gec/engine/types";
import { Feather, Shield, Swords } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cardFace, entity } from "../../../game/messages";
import { suitAppearance } from "../../../game/presentation/suit-appearance";
import { text } from "../../../shared/i18n/translator";
import { FourPointStar } from "../../../shared/ui/FourPointStar";
import { cardDetails } from "../Hand/CardButton";
import * as S from "../styles";
import type { DetailBinding } from "../useDetails";

const slots = [
  {
    type: "武器牌",
    icon: <Swords size="1em" />,
    label: "match.slot.weapon.label",
    index: 0,
  },
  {
    type: "防具牌",
    icon: <Shield size="1em" />,
    label: "match.slot.armor.label",
    index: 0,
  },
  {
    type: "翅膀牌",
    icon: <Feather size="1em" />,
    label: "match.slot.wing.label",
    index: 0,
  },
  {
    type: "翅膀牌",
    icon: <Feather size="1em" />,
    label: "match.slot.wing.label",
    index: 1,
  },
  {
    type: "宝物牌",
    icon: <FourPointStar outline />,
    label: "match.slot.treasure.label",
    index: 0,
  },
] as const;

export function EquipmentSlots({
  compact = false,
  equipment: previews,
  inspect,
  wingSlots,
}: {
  compact?: boolean;
  equipment: readonly PreviewCard[];
  inspect: DetailBinding;
  wingSlots?: Fighter["wingSlots"];
}) {
  const { t } = useTranslation();
  const equipment = previews.filter(isKnownCard);
  const wings = wingSlotCards(
    equipment.filter(({ kind }) => cards[kind]?.template.子类型 === "翅膀牌"),
    wingSlots,
  );
  return (
    <S.EquipmentSlots>
      {slots.map(({ type, icon, label, index }) => {
        if (
          compact &&
          type === "翅膀牌" &&
          !wings[index] &&
          (index === 1 || wings[1])
        )
          return null;
        const card =
          type === "翅膀牌"
            ? wings[index]
            : equipment.find(
                ({ kind }) => cards[kind]?.template.子类型 === type,
              );
        const slot = text(t, label, { index: index + 1 });
        const key = `${type}-${index}`;
        if (!card)
          return (
            <S.EmptySlot
              key={key}
              role="img"
              aria-label={text(t, "match.slot.empty.label", { slot })}
              data-region="equipment"
              title={slot}
            >
              <span aria-hidden="true">{icon}</span>
            </S.EmptySlot>
          );
        const name = entity(t, "cards", card.kind, "name");
        const face = cardFace(t, card, true);

        return (
          <S.FilledSlot
            data-region="equipment"
            data-nav-id={card.id}
            data-equipped={card.id}
            data-zone={compact ? "equipment" : undefined}
            data-half={
              compact && type === "翅膀牌" && Boolean(wings[0] && wings[1])
            }
            type="button"
            key={key}
            aria-label={`${slot} · ${name} ${face}`}
            {...inspect(cardDetails(t, card.kind, card))}
          >
            <span aria-hidden="true">{icon}</span>
            <strong>{name}</strong>
            {!compact && (
              <span style={suitAppearance(card.suit).style}>{face}</span>
            )}
          </S.FilledSlot>
        );
      })}
    </S.EquipmentSlots>
  );
}
