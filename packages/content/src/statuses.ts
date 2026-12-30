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
} as const satisfies Record<
  NonNullable<StatusTemplate["禁止"]>[number],
  string
>;

function loadStatus(template: StatusTemplate): StatusRule {
  const {
    名称: _name,
    描述: _description,
    进入救援时触发: _rescue,
    禁止,
    受伤解除阈值,
    濒死解除,
    受伤增加,
    附着解除,
    回合开始前解除,
    任意回合结束后解除,
    回合外用牌后,
    受到元素伤害后,
    ...unhandled
  } = template;
  unhandled satisfies Record<string, never>;
  return {
    block: 禁止?.map((key) => blocks[key]),
    clearOnElement:
      附着解除 === "任意" ? "any" : 附着解除?.map((name) => elementCodes[name]),
    clearOnDamage: 受伤解除阈值,
    clearOnDying: 濒死解除,
    boostDamage: 受伤增加,
    beforeTurn: 回合开始前解除,
    afterTurn: 任意回合结束后解除,
    afterUse: 回合外用牌后,
    afterElementalDamage: 受到元素伤害后,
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
