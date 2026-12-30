import { 定义技能 } from "@gec/dsl";
import { 到自己, 增加, 计算 } from "@gec/dsl/language/query";

export default 定义技能({
  名称: "隐匿",
  类型: "锁定技",
  描述: "锁定技，计算其它角色与你的距离时始终加 1。",
  修正: [计算("距离", 增加(1), 到自己)],
});
