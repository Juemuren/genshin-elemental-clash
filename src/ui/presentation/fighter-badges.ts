import type { Fighter } from "../../engine/types";
import type { UiKey } from "../i18n/text";

type PublicFighter = Omit<Fighter, "hand">;
interface FighterBadge {
  key: UiKey;
  count: (fighter: PublicFighter, handCount: number) => number;
  hideZero?: boolean;
}
export const fighterBadges: readonly FighterBadge[] = [
  { key: "sp", count: (fighter) => fighter.sp },
  { key: "handCount", count: (_fighter, handCount) => handCount },
  { key: "limited", count: (fighter) => fighter.limited, hideZero: true },
  {
    key: "erosion",
    count: (fighter) => fighter.counters.erosion ?? 0,
    hideZero: true,
  },
];
