export const 花色 = ["梅花", "黑桃", "方片", "红桃"] as const;
export const 点数 = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
] as const;
export const 元素 = ["火", "水", "风", "雷", "草", "冰", "岩"] as const;
export const 阶段 = [
  "准备阶段",
  "开始阶段",
  "判定阶段",
  "摸牌阶段",
  "出牌阶段",
  "弃牌阶段",
  "结束阶段",
] as const;
export type PhaseName = (typeof 阶段)[number];
export type ElementName = (typeof 元素)[number];
