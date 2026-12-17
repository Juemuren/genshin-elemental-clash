import { 定义技能 } from "../../../dsl";
import { 禁止 } from "../../../language/query";

export default 定义技能({
  名称: "缴械",
  类型: "锁定技",
  描述: "锁定技，你的装备区无法置入任何装备牌。",
  修正: [禁止("装备")],
});
