import type { Seat } from "@gec/engine/types";
import type { TFunction } from "i18next";
import { copy } from "../../game/messages";

const zones = {
  手牌区: "match.zone.hand",
  装备区: "match.zone.equipment",
  判定区: "match.zone.judgment",
  角色牌上方: "match.zone.aboveCharacter",
  牌堆: "match.zone.deck",
  弃牌堆: "match.zone.discard",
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
  return copy(t, "match.zone.owned", {
    zone: named,
    owner:
      owner === seat
        ? copy(t, "match.zone.self")
        : copy(t, "match.fighter.seatNumber", { seat: owner + 1 }),
  });
}
