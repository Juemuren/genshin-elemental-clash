import type { 规则事件 } from "@gec/dsl";
import { isAttack, type Rulebook, requireCardRule } from "../rules/rules";

export function eventCard(rules: Rulebook, card: string): 规则事件["卡牌"] {
  const definition = requireCardRule(rules, card, "构造规则事件");
  return {
    名称: card,
    子类型: definition.template?.子类型,
    是攻击牌: isAttack(definition),
  };
}

export const equipmentZone = "装备区";
