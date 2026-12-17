import { 定义技能 } from "../../../dsl";
import { 子类型为, 计算, 设为 } from "../../../language/query";

export default 定义技能({
  名称: "吃饭",
  类型: "锁定技",
  描述: "锁定技，你的所有恢复牌 Cost 为 0。",
  修正: [计算("费用", 设为(0), 子类型为("恢复牌"))],
});
