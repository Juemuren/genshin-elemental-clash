import { 定义技能 } from "@gec/dsl";
import { 元素为, 生命 } from "@gec/dsl/language/query";
export default 定义技能({
  名称: "冰火",
  类型: "锁定技",
  描述: "锁定技，当 HP 大于等于 5 时，你的神之眼为冰属性；当 HP 小于等于 4 时，为火属性。",
  修正: [元素为("神之眼属性", "冰", 生命.至少(5)), 元素为("神之眼属性", "火")],
});
