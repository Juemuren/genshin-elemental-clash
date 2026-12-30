import { equipmentZone, eventCard } from "../query/card";
import type { GameQuery } from "../resolution/core";
import { requireCardRule } from "../rules/rules";
import { characterId as instanceId } from "../state/zones";
import type { Card, Seat } from "../types";
import { fighterAt } from "../types";

export function extraTargetDistance(game: GameQuery, seat: Seat, card: Card) {
  const { adjustment, override } = game.modifiers(seat, {
    种类: "计算额外目标距离",
    卡牌: eventCard(game.rules, card.kind),
  });
  return override ?? -1 + adjustment;
}

export function extraTargetCount(game: GameQuery, seat: Seat, card: Card) {
  const { adjustment, override } = game.modifiers(seat, {
    种类: "计算额外目标数",
    卡牌: eventCard(game.rules, card.kind),
  });
  return Math.max(0, override ?? adjustment);
}

export function seatDistance(
  game: GameQuery,
  seat: Seat,
  target: Seat,
  card?: Card,
) {
  if (seat === target) return 1;
  const living = game
    .seatsFrom(seat)
    .filter((position) => !fighterAt(game.state.fighters, position).dead);
  const offset = living.indexOf(target);
  const base = offset < 0 ? 1 : Math.min(offset, living.length - offset);
  const { adjustment, override } = game.modifiers(
    seat,
    {
      种类: "计算距离",
      从: instanceId(game, seat),
      目标: instanceId(game, target),
      卡牌: card ? eventCard(game.rules, card.kind) : undefined,
    },
    target,
  );
  const fixed = game.state.distances?.[`${seat}:${target}`];
  return Math.max(1, override ?? fixed ?? base + adjustment);
}

export function attackRange(game: GameQuery, seat: Seat, card?: Card) {
  const weapon = game
    .pile(seat, equipmentZone)
    .find(
      (card) =>
        requireCardRule(game.rules, card.kind, "查询装备").template?.子类型 ===
        "武器牌",
    );
  const template =
    weapon && requireCardRule(game.rules, weapon.kind, "查询装备").template;
  const range = template?.子类型 === "武器牌" ? template.攻击范围 : 1;
  const { adjustment, override } = game.modifiers(seat, {
    种类: "计算攻击范围",
    角色: instanceId(game, seat),
    卡牌: card ? eventCard(game.rules, card.kind) : undefined,
  });
  return Math.max(
    1,
    override ?? range + adjustment + (game.state.extraRanges?.[seat] ?? 0),
  );
}
