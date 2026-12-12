import type { TFunction } from "i18next";
import type { Seat } from "../../../engine/types";
import { copy } from "../../i18n";

const zones = {
  手牌区: "handZone",
  装备区: "equipmentZone",
  判定区: "judgmentZone",
  角色牌上方: "aboveCharacter",
  装备牌上: "onEquipment",
  牌堆: "deckZone",
  弃牌堆: "discardZone",
} as const;

export function zoneLabel(
  t: TFunction,
  seat: Seat,
  zone: keyof typeof zones,
  owner?: Seat,
  name?: string,
) {
  const label = copy(t, zones[zone]);
  if (zone === "牌堆" || zone === "弃牌堆") return label;
  const named = name ? [label, name].join(" · ") : label;
  if (owner === undefined) return named;
  return copy(t, "ownedZone", {
    zone: named,
    owner:
      owner === seat
        ? copy(t, "self")
        : copy(t, "seatNumber", { seat: owner + 1 }),
  });
}
