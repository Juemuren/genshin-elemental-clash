import type { Seat } from "@gec/engine/types";
import type { TFunction } from "i18next";
import { text } from "../../shared/i18n/translator";

const zones = {
  手牌区: "match.zone.hand.label",
  装备区: "match.zone.equipment.label",
  判定区: "match.zone.judgment.label",
  角色牌上方: "match.zone.aboveCharacter.label",
  牌堆: "match.zone.deck.label",
  弃牌堆: "match.zone.discard.label",
} as const;

export function zoneLabel(
  t: TFunction,
  seat: Seat,
  zone: keyof typeof zones,
  owner?: Seat,
  name?: string,
) {
  const label = text(t, zones[zone]);
  if (zone === "牌堆" || zone === "弃牌堆") return label;
  const named = name ? [label, name].join(" · ") : label;
  if (owner === undefined) return named;
  return text(t, "match.zone.owned.label", {
    zone: named,
    owner:
      owner === seat
        ? text(t, "match.zone.self.label")
        : text(t, "match.fighter.seatNumber.label", { seat: owner + 1 }),
  });
}
