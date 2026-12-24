import type { VisibleSeat } from "@gec/controllers/types";
import type { UiKey } from "../i18n/text";

type PublicFighter = VisibleSeat["fighter"];
interface FighterBadge {
  key: UiKey;
  icon: string;
  count: (fighter: PublicFighter, handCount: number) => number;
  hideZero?: boolean;
}
export const fighterBadges: readonly FighterBadge[] = [
  {
    key: "fighter.handCount",
    icon: "▤",
    count: (_fighter, handCount) => handCount,
  },
  {
    key: "fighter.limited",
    icon: "★",
    count: (fighter) => fighter.points.限定积分 ?? 0,
    hideZero: true,
  },
  {
    key: "fighter.erosion",
    icon: "◆",
    count: (fighter) => fighter.points.磨损积分 ?? 0,
    hideZero: true,
  },
  {
    key: "fighter.lifePoints",
    icon: "+♥",
    count: (fighter) => fighter.points.生命积分 ?? 0,
    hideZero: true,
  },
  {
    key: "fighter.actionPoints",
    icon: "+↑",
    count: (fighter) => fighter.points.行动积分 ?? 0,
    hideZero: true,
  },
];
