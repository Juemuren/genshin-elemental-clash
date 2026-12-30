import { font } from "../../../../../assets/fonts";

export const focusOutlineWidth = 2;

// Board isolates these layers from the application header.
export const matchLayers = {
  content: 1,
  status: 2,
  controls: 3,
  effects: 4,
  decision: 5,
  details: 6,
  help: 7,
} as const;

// Local to a fighter, the hand, or a decision panel.
export const cardLayers = {
  decoration: -1,
  target: 1,
  raised: 2,
  dropSlot: 3,
  dragging: 4,
} as const;

export const cardSize = { width: 94, height: 127, gap: 7 } as const;

export const typography = {
  numeric: "tabular-nums",
  family: font.stack,
  size: {
    micro: 10,
    tiny: 11,
    caption: 12,
    small: 13,
    compact: 14,
    body: 16,
    label: "0.75rem",
    detail: "0.85rem",
    heading: "1.125rem",
    title: "clamp(2rem, 5vw, 3.15rem)",
  },
  weight: {
    medium: 600,
    semibold: 650,
    bold: 700,
  },
  lineHeight: {
    single: 1,
    tight: 1.1,
    compact: 1.15,
    reading: 1.5,
    relaxed: 1.6,
  },
} as const;

export const radius = {
  xs: 4,
  sm: 5,
  md: 6,
  lg: 8,
  xl: 9,
  "2xl": 10,
  "3xl": 12,
  round: "50%",
} as const;

export const shadow = {
  floating: "0 8px 22px var(--shadow-strong)",
  inset: "inset 0 1px 3px var(--shadow-strong)",
  text: "0 1px 4px var(--shadow)",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  compact: "0.5rem",
  regular: "0.75rem",
  section: "1.25rem",
} as const;

export const iconSize = {
  inline: "1em",
  control: "1.25em",
  menu: `${24 / 21}em`,
} as const satisfies Record<string, `${number}em`>;
export const iconStroke = { regular: 1.75, menu: 1.5 } as const;
