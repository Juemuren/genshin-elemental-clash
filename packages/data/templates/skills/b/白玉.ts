import { 定义技能 } from "@gec/dsl";
import { 伤害, 减少, 计算 } from "@gec/dsl/language/query";

export default 定义技能({
  名称: "白玉",
  类型: "锁定技",
  描述: "锁定技，你受到的伤害始终减少 x/2 点。（x 为伤害值，x/2 向下取整）",
  修正: [计算("伤害", 减少(伤害.整除(2)))],
});
