import type { Resolution } from "../resolution/core";
import { queueSkillTriggers } from "../resolution/triggers";
import type { Card, Seat } from "../types";
import { fighterAt } from "../types";
import { characterId as instanceId } from "./zones";

export function spendAP(game: Resolution, seat: Seat, amount: number) {
  fighterAt(game.state.fighters, seat).ap -= amount;
}

export function payForCard(
  game: Resolution,
  seat: Seat,
  card: Card,
  cost?: number,
) {
  if (game.state.freeCards?.[seat]) game.state.freeCards[seat]--;
  else spendAP(game, seat, cost ?? game.cost(seat, card));
}

export function heal(game: Resolution, seat: Seat, amount: number) {
  const fighter = fighterAt(game.state.fighters, seat);
  const healed = Math.min(amount, game.limit(seat, "HP") - fighter.hp);
  if (healed <= 0) return;
  fighter.hp += healed;
  game.log(
    {
      kind: "healed",
      character: game.characterRef(seat),
      amount: healed,
    },
    [seat],
  );
  queueSkillTriggers(
    game,
    { 种类: "回复生命点数后", 角色: instanceId(game, seat), 点数: healed },
    [seat],
  );
}

export function restoreAP(game: Resolution, seat: Seat, amount: number) {
  const fighter = fighterAt(game.state.fighters, seat);
  const restored = Math.min(amount, game.limit(seat, "AP") - fighter.ap);
  fighter.ap += restored;
  game.log(
    {
      kind: "restored",
      character: game.characterRef(seat),
      amount: restored,
    },
    [seat],
  );
}

export function changePoints(
  game: Resolution,
  seat: Seat,
  point: string,
  amount: number,
) {
  const { points } = fighterAt(game.state.fighters, seat);
  if (!Object.hasOwn(game.rules.points, point) || !Number.isSafeInteger(amount))
    throw new Error("无效的积分变动");
  const previous = points[point] ?? 0;
  const change = Math.max(-previous, amount);
  if (!change) return;
  points[point] = previous + change;
  game.log(
    {
      kind: change > 0 ? "pointsGained" : "pointsLost",
      character: game.characterRef(seat),
      point,
      count: Math.abs(change),
    },
    [seat],
  );
  if (change < 0)
    queueSkillTriggers(
      game,
      {
        种类: "失去积分",
        角色: instanceId(game, seat),
        名称: point,
        数量: -change,
      },
      [seat],
    );
}

export function spendPoints(
  game: Resolution,
  seat: Seat,
  point: string,
  cost: number,
) {
  if ((fighterAt(game.state.fighters, seat).points[point] ?? 0) < cost)
    return false;
  changePoints(game, seat, point, -cost);
  return true;
}
