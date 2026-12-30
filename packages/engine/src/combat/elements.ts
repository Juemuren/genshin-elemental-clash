import { elementCodes } from "@gec/dsl/encoding";
import { reactionAt } from "@gec/dsl/language/elements";
import { seatDistance } from "../query/range";
import type { Resolution } from "../resolution/core";
import { queueDamage } from "../resolution/hits";
import type { StatusRule } from "../rules/rules";
import { discardCards, discardEquipment } from "../state/cards";
import { changePoints } from "../state/resources";
import { applyStatus, clearStatus } from "../state/status";
import type { Hit, Seat } from "../types";
import { fighterAt } from "../types";

function elementalDamage(
  game: Resolution,
  target: Seat,
  amount: number,
  element: string,
) {
  game.push({
    kind: "hit",
    hit: { target, amount, element, noAura: true },
  });
}

export function statusDamage(
  game: Resolution,
  seat: Seat,
  status: string,
  effect: NonNullable<StatusRule["afterUse"]>,
  clear: boolean,
) {
  // 按解除前的局面计数，伤害结算时状态已经解除。
  const amount =
    effect.点数 === "同状态角色数"
      ? game.state.fighters.filter((f) => f.statuses.includes(status)).length
      : effect.点数;
  if (clear) clearStatus(game, seat, status);
  elementalDamage(game, seat, amount, elementCodes[effect.元素]);
}

export function transferDamage(game: Resolution, status: string, hit: Hit) {
  if (!clearStatus(game, hit.target, status)) return;
  const next = game.seatsFrom(hit.target).find((position) => {
    const fighter = fighterAt(game.state.fighters, position);
    return !fighter.dead && fighter.statuses.includes(status);
  });
  if (next !== undefined)
    queueDamage(game, { ...hit, receipt: undefined, target: next });
}

export function resolveReaction(
  game: Resolution,
  target: Seat,
  previous: string,
  incoming: string,
) {
  const rule = reactionAt(game.rules.reactions, previous, incoming);
  const fighter = fighterAt(game.state.fighters, target);
  for (const op of rule?.steps ?? []) {
    switch (op.kind) {
      case "damage":
      case "attach": {
        // 结算栈后进先出，按逆序入栈才能按座次结算。
        const seats =
          op.pool === "self"
            ? [target]
            : game
                .seatsFrom(target)
                .filter(
                  (t) =>
                    !fighterAt(game.state.fighters, t).dead &&
                    seatDistance(game, target, t) === 1,
                )
                .reverse();
        for (const seat of seats) {
          if (op.kind === "damage")
            elementalDamage(game, seat, op.count, op.element);
          else
            game.push({
              kind: "attach",
              target: seat,
              element: op.element,
            });
        }
        break;
      }
      case "retain":
        fighter.aura = op.element;
        break;
      case "status":
        applyStatus(game, target, op.name);
        break;
      case "gainPoints":
        changePoints(game, target, op.point, op.count);
        break;
      case "loseAll":
        switch (op.resource) {
          case "AP":
            fighter.ap = 0;
            break;
          case "SP":
            fighter.sp = 0;
            break;
          case "装备":
            discardEquipment(game, target);
            break;
          case "手牌":
            discardCards(game, target, fighter.hand.splice(0));
            break;
          default:
            op.resource satisfies never;
        }
        break;
      default:
        op satisfies never;
    }
  }
}
