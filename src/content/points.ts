import type { PointTemplate } from "../../data/dsl";
import { pointTemplates } from "../../data/templates/points";
import { dying } from "../engine/combat";
import type { PointRule } from "../engine/rules";

function loadPoint({
  名称,
  技能类型,
  出牌阶段,
  结束阶段,
}: PointTemplate): PointRule {
  const rule: PointRule = { skillType: 技能类型 };
  if (出牌阶段)
    rule.use = {
      cost: 出牌阶段.消耗,
      apply(game, seat) {
        if (出牌阶段.增加 === "HP") game.heal(seat, 出牌阶段.点数);
        else game.state.fighters[seat].ap += 出牌阶段.点数;
      },
    };
  if (结束阶段)
    rule.endPhase = {
      cost: 结束阶段.消耗,
      apply(game, seat) {
        const amount = 结束阶段.流失生命点数;
        game.state.fighters[seat].hp -= amount;
        game.log(
          {
            kind: "pointHpLost",
            point: 名称,
            amount,
            character: game.characterId(seat),
          },
          [seat],
        );
        dying(game, seat);
      },
    };
  return rule;
}
export const points = Object.fromEntries(
  Object.values(pointTemplates).map((template) => [
    template.名称,
    loadPoint(template),
  ]),
);
