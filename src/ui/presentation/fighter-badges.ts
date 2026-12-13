import type { Fighter } from "../../engine/types";
import type { UiKey } from "../i18n/text";

type PublicFighter = Omit<Fighter, "hand">;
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
    icon: "✦",
    count: (fighter) => fighter.limited,
    hideZero: true,
  },
  {
    key: "fighter.erosion",
    icon: "◈",
    count: (fighter) => fighter.counters.erosion ?? 0,
    hideZero: true,
  },
];
