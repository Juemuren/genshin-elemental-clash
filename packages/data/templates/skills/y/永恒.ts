import { 定义技能 } from "@gec/dsl";
import { 禁止, 阶段为 } from "@gec/dsl/language/query";
export default 定义技能({
  名称: "永恒",
  类型: "锁定技",
  描述: "锁定技，你的摸牌阶段和出牌阶段无法被跳过。",
  修正: [禁止("跳过阶段", 阶段为("摸牌阶段", "出牌阶段"))],
});
