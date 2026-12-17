import { 定义技能 } from "../../../dsl";
import { 禁止 } from "../../../language/query";

export default 定义技能({
  名称: "束手",
  类型: "锁定技",
  描述: "锁定技，你无法打出或使用任何手牌。",
  修正: [禁止("用牌")],
});
