import { stageSize } from "../../shared/styles/mixins";

export const seatWidth = 122;

export const boardLayout = {
  sidebarWidth: 228,
  footerHeight: 174,
  equipmentWidth: 158,
  localFighterWidth: 295,
  skillsWidth: 86,
  portraitWidth: 110,
} as const;

const actionBase = 36;
export const actionSize = {
  base: actionBase,
  normal: stageSize({ base: actionBase, limit: 54 }),
  touch: stageSize({ base: actionBase, limit: 58, screenMin: 28 }),
} as const;
