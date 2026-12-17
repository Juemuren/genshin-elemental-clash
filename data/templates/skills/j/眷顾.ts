import { 定义技能 } from "../../../dsl";
import { 减少, 攻击牌, 计算 } from "../../../language/query";

export default 定义技能({
  名称: "眷顾",
  类型: "锁定技",
  描述: "你的所有攻击牌 Cost 减少 1 点。",
  修正: [计算("费用", 减少(1), 攻击牌)],
});
