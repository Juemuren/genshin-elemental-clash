import { 定义技能 } from "@gec/dsl";
import { 牌名为, 禁止 } from "@gec/dsl/language/query";

export default 定义技能({
  名称: "谦劳",
  类型: "锁定技",
  描述: "锁定技，你无法成为【顺手牵羊】和【摸鱼真好】的目标。",
  修正: [禁止("卡牌目标", 牌名为("顺手牵羊", "摸鱼真好"))],
});
