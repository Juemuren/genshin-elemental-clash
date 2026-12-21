import { statusTemplates } from "@gec/data/templates/statuses";
import type { StatusTemplate } from "@gec/dsl";
import { elementCodes } from "@gec/dsl/encoding";

import type { StatusRule } from "@gec/engine/rules";

const blocks = {
  手牌: "cards",
  技能: "skills",
  防御: "defense",
  伤害: "damage",
  附着: "attachment",
} as const;

function loadStatus(template: StatusTemplate): StatusRule {
  const { 附着解除, 回合开始前解除, 任意回合结束后解除, 回合外用牌后 } =
    template;
  return {
    block: template.禁止?.map((key) => blocks[key]),
    clearOnElement:
      附着解除 === "任意" ? "any" : 附着解除?.map((name) => elementCodes[name]),
    clearOnDamage: template.受伤解除阈值,
    clearOnDying: template.濒死解除,
    boostDamage: template.受伤增加,
    beforeTurn: 回合开始前解除,
    afterTurn: 任意回合结束后解除,
    afterUse: 回合外用牌后,
    afterElementalDamage: template.受到元素伤害后,
  };
}

export const statuses = Object.fromEntries(
  Object.values(statusTemplates).map((template) => [
    template.名称,
    loadStatus(template),
  ]),
);
const rescue = Object.values(statusTemplates).filter(
  (template) => template.进入救援时触发,
);
if (rescue.length !== 1 || !rescue[0])
  throw new Error("必须定义一个进入救援时触发的状态");
export const rescueStatus = rescue[0].名称;
