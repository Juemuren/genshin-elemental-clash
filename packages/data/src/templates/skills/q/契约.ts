import { 定义技能 } from "@gec/dsl";
import { 响应牌为, 子类型为, 禁止 } from "@gec/dsl/language/query";
export default 定义技能({
  名称: "契约",
  类型: "锁定技",
  描述: "锁定技，你使用的延时锦囊牌无法被【无懈可击】抵消。",
  修正: [禁止("手牌响应", 子类型为("延时锦囊牌"), 响应牌为("无懈可击"))],
});
