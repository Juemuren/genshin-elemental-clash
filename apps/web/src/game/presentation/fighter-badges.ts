import type { VisibleSeat } from "@gec/controllers/types";
import type { TextKey } from "../../shared/i18n/translator";

type PublicFighter = VisibleSeat["fighter"];
interface FighterBadge {
  key: TextKey;
  icon: "hand" | "limited" | "erosion" | "life" | "action";
  count: (fighter: PublicFighter, handCount: number) => number;
  hideZero: boolean;
}
export const fighterBadges = [
  {
    key: "match.fighter.handCount.label",
    icon: "hand",
    hideZero: false,
    count: (_fighter, handCount) => handCount,
  },
  {
    key: "match.fighter.limited.label",
    icon: "limited",
    count: (fighter) => fighter.points.限定积分 ?? 0,
    hideZero: true,
  },
  {
    key: "match.fighter.erosion.label",
    icon: "erosion",
    count: (fighter) => fighter.points.磨损积分 ?? 0,
    hideZero: true,
  },
  {
    key: "match.fighter.lifePoints.label",
    icon: "life",
    count: (fighter) => fighter.points.生命积分 ?? 0,
    hideZero: true,
  },
  {
    key: "match.fighter.actionPoints.label",
    icon: "action",
    count: (fighter) => fighter.points.行动积分 ?? 0,
    hideZero: true,
  },
] as const satisfies readonly FighterBadge[];
