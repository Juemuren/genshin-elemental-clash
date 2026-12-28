import type { VisibleSeat } from "@gec/controllers/types";
import type { UiKey } from "../i18n/text";

type PublicFighter = VisibleSeat["fighter"];
interface FighterBadge {
  key: UiKey;
  icon: "hand" | "limited" | "erosion" | "life" | "action";
  count: (fighter: PublicFighter, handCount: number) => number;
  hideZero: boolean;
}
export const fighterBadges = [
  {
    key: "fighter.handCount",
    icon: "hand",
    hideZero: false,
    count: (_fighter, handCount) => handCount,
  },
  {
    key: "fighter.limited",
    icon: "limited",
    count: (fighter) => fighter.points.限定积分 ?? 0,
    hideZero: true,
  },
  {
    key: "fighter.erosion",
    icon: "erosion",
    count: (fighter) => fighter.points.磨损积分 ?? 0,
    hideZero: true,
  },
  {
    key: "fighter.lifePoints",
    icon: "life",
    count: (fighter) => fighter.points.生命积分 ?? 0,
    hideZero: true,
  },
  {
    key: "fighter.actionPoints",
    icon: "action",
    count: (fighter) => fighter.points.行动积分 ?? 0,
    hideZero: true,
  },
] as const satisfies readonly FighterBadge[];
