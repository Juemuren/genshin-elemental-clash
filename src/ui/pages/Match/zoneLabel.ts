import type { TFunction } from "i18next";
import type { Seat } from "../../../engine/types";
import { copy } from "../../i18n";

const zones = {
  手牌区: "zone.hand",
  装备区: "zone.equipment",
  判定区: "zone.judgment",
  角色牌上方: "zone.aboveCharacter",
  装备牌上: "zone.onEquipment",
  牌堆: "zone.deck",
  弃牌堆: "zone.discard",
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
  return copy(t, "zone.owned", {
    zone: named,
    owner:
      owner === seat
        ? copy(t, "zone.self")
        : copy(t, "fighter.seatNumber", { seat: owner + 1 }),
  });
}
