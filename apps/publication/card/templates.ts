import type { CardTemplate, ElementName, 花色 } from "@gec/dsl";
export const sizes = {
  角色: [105, 148.5],
  手牌: [70, 99],
  身份: [70, 99],
  点数: [70, 24.75],
  标记: [21, 24.75],
} as const;
export type Kind = keyof typeof sizes;
export const elements: Record<ElementName, [string, string]> = {
  火: ["pyro", "#a03b2d"],
  水: ["hydro", "#18588e"],
  风: ["ameno", "#176d66"],
  雷: ["electro", "#5b418e"],
  草: ["dendro", "#507329"],
  冰: ["cryo", "#215d76"],
  岩: ["geo", "#926019"],
};
export const points: Record<"HP" | "AP" | "SP", string> = {
  HP: "#992f44",
  AP: "#18604e",
  SP: "#334d83",
};
export const suits: Record<(typeof 花色)[number] | "草花", string> = {
  黑桃: "♠",
  梅花: "♣",
  草花: "♣",
  红桃: "♥",
  方片: "♦",
};

export const typography = {
  font: "Noto Sans SC, Microsoft YaHei, Noto Sans CJK SC, sans-serif",
  sizes: [3.85, 3.55, 3.2],
  leading: 1.32,
  compactLeading: 1.25,
  gap: 3,
  inset: 1,
  minBlock: 9,
  color: "#101f32",
  opacity: 0.86,
  nameSize: 6.4,
  nameWidth: 50,
} as const;

export const panels = {
  角色: {
    x: 15,
    width: 87,
    bottom: 139,
    textX: 23,
    right: 3,
    maxHeight: 78,
    compactHeight: 110,
  },
  手牌: {
    x: 2.5,
    width: 65,
    bottom: 89,
    textX: 6,
    right: 3.5,
    maxHeight: 65,
    compactHeight: 65,
  },
} as const;

export const colors = {
  roles: { 神明: "#61401d", 愚人: "#452137" } as Record<string, string>,
  hands: {
    装备牌: "#503765",
    锦囊牌: "#803433",
    基本牌: "#173f51",
  } satisfies Record<CardTemplate["类型"], string>,
  gold: "#f3d79c",
  specialGold: "#ffcb66",
  tint: 12,
  handTint: "#fff6df",
  handGold: "#d5b170",
  paper: "#f8f5ec",
  red: "#b92430",
  black: "#172238",
  score: "#88552f",
  status: "#513d69",
} as const;

export const icons = {
  point: { inset: 2, maxSize: 14, scale: 0.8 },
  element: { x: 4, y: 2.5, size: 13 },
  vision: { x: 3.4, y: 10, size: 10 },
} as const;
export const identityStyle = {
  center: 0.39,
  radius: 0.28,
  size: 9,
} as const;
export const backStyle = {
  center: 0.39,
  radius: 0.28,
  size: 6,
} as const;
