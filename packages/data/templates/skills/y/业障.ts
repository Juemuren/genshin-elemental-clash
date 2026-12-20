import { type CardConversion, 定义技能 } from "@gec/dsl";
import { 减少生命上限, 失去积分后 } from "@gec/dsl/language";
import { 子类型为, 禁止 } from "@gec/dsl/language/query";
export default 定义技能({
  名称: "业障",
  类型: "锁定技",
  描述: "锁定技，你无法装备防具牌，你所有的防具牌均视为【北地烟熏鸡】；若你已发动过【靖妖】，则你每失去 1 个【磨损积分】都要减少 1 点 HP 上限。",
  当作手牌: (["使用", "打出"] as const).map(
    (方式): CardConversion => ({
      方式,
      当作: "北地烟熏鸡",
      数量: 1,
      要求: { 每张: { 子类型: "防具牌" } },
    }),
  ),
  修正: [禁止("装备", 子类型为("防具牌"))],
  响应: [失去积分后("磨损积分", "靖妖", 减少生命上限)],
});
