import { 定义技能 } from "@gec/dsl";
import { 从自己, 用牌时, 计算, 设为 } from "@gec/dsl/language/query";

export default 定义技能({
  名称: "自由",
  类型: "锁定技",
  描述: "锁定技，你使用的牌无距离和攻击范围限制。",
  修正: [计算("距离", 设为(1), 从自己, 用牌时)],
});
