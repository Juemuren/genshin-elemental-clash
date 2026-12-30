import { 定义技能 } from "@gec/dsl";
import { 增加, 攻击牌, 目标护盾, 计算 } from "@gec/dsl/language/query";

export default 定义技能({
  名称: "破盾",
  类型: "锁定技",
  描述: "锁定技，使用攻击牌造成伤害后，若目标 SP 大于 1，则 1 点伤害可使目标减少 2 点 SP。",
  修正: [计算("每点伤害消耗护盾", 增加(1), 攻击牌, 目标护盾.至少(2))],
});
