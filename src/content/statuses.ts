import type { StatusTemplate } from "../../data/dsl";
import { elementCodes } from "../../data/encoding";
import { statusTemplates } from "../../data/templates/statuses";
import type { Resolution } from "../engine/core";
import type { StatusRule } from "../engine/rules";
import type { Seat } from "../engine/types";
import { elementalDamage } from "./elements";

const blocks = {
  手牌: "cards",
  技能: "skills",
  防御: "defense",
  伤害: "damage",
  附着: "attachment",
} as const;
type Damage = NonNullable<StatusTemplate["回合外用牌后"]>;

function loadStatus(template: StatusTemplate): StatusRule {
  const { 名称, 附着解除, 回合开始前解除, 任意回合结束后解除, 回合外用牌后 } =
    template;
  const rule: StatusRule = {
    block: template.禁止?.map((key) => blocks[key]),
    clearOnElement:
      附着解除 === "任意" ? "any" : 附着解除?.map((name) => elementCodes[name]),
    clearOnDamage: template.受伤解除阈值,
    clearOnDying: template.濒死解除,
    boostDamage: template.受伤增加,
  };
  function damage(
    game: Resolution,
    seat: Seat,
    effect: Damage,
    clear: boolean,
  ) {
    const amount =
      effect.点数 === "同状态角色数"
        ? game.state.fighters.filter((fighter) =>
            fighter.statuses.includes(名称),
          ).length
        : effect.点数;
    if (clear) game.clearStatus(seat, 名称);
    elementalDamage(game, seat, amount, elementCodes[effect.元素]);
  }
  if (回合开始前解除)
    rule.beforeTurn = (game, seat) => {
      if (回合开始前解除 === "跳过回合") {
        game.clearStatus(seat, 名称);
        return "skip";
      }
      game.state.stack.push({ kind: "advance" });
      damage(game, seat, 回合开始前解除, true);
      return "resume";
    };
  if (任意回合结束后解除)
    rule.afterTurn = (game, seat) =>
      damage(game, seat, 任意回合结束后解除, true);
  if (回合外用牌后)
    rule.afterUse = (game, seat) => {
      if (game.state.turn !== seat) damage(game, seat, 回合外用牌后, false);
    };
  if (template.受到元素伤害后)
    rule.afterElementalDamage = (game, hit) => {
      if (!game.clearStatus(hit.target, 名称)) return;
      const next = game.seatsFrom(hit.target).find((position) => {
        const fighter = game.state.fighters[position];
        return !fighter.dead && fighter.statuses.includes(名称);
      });
      if (next !== undefined)
        game.damage({ ...hit, receipt: undefined, target: next });
    };
  return rule;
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
if (rescue.length !== 1) throw new Error("必须定义一个进入救援时触发的状态");
export const rescueStatus = rescue[0].名称;
