import { type CardConversion, 定义技能 } from "@gec/dsl";

export default 定义技能({
  名称: "嗜酒",
  类型: "普通技",
  描述: "你可以将黑桃牌当【北地烟熏鸡】使用或打出。",
  当作手牌: (["使用", "打出"] as const).map(
    (方式): CardConversion => ({
      方式,
      当作: "北地烟熏鸡",
      数量: 1,
      区域列表: ["手牌区", "装备区"],
      要求: { 每张: { 花色: "黑桃" } },
    }),
  ),
});
