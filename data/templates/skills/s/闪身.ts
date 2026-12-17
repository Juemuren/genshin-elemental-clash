import { 定义技能 } from "../../../dsl";
import { 减少, 牌名为, 计算 } from "../../../language/query";
export default 定义技能({
  名称: "闪身",
  类型: "锁定技",
  描述: "锁定技，你的【闪避】Cost 减少 1 点。",
  修正: [计算("费用", 减少(1), 牌名为("闪避"))],
});
