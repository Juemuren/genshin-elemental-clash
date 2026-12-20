import { 定义技能 } from "@gec/dsl";
import { 从自己, 减少, 计算 } from "@gec/dsl/language/query";

export default 定义技能({
  名称: "追击",
  类型: "锁定技",
  描述: "锁定技，计算你与其它角色的距离时始终减 1。",
  修正: [计算("距离", 减少(1), 从自己)],
});
