import { dying } from "../combat/combat";
import { statusDamage } from "../combat/elements";
import { excessHand } from "../resolution/control";
import type { Resolution } from "../resolution/core";
import { queueSkillTriggers } from "../resolution/triggers";
import { nextTurn } from "../rules/mode";
import { drawCards, removeFromHand } from "../state/cards";
import { prepareGenerals } from "../state/generals";
import { heal, spendPoints } from "../state/resources";
import { clearStatus } from "../state/status";
import { characterId as instanceId, seatOf } from "../state/zones";
import { fighterAt, type Seat } from "../types";

export function changeTurn(game: Resolution) {
  const state = game.state;
  delete state.distances;
  delete state.restrictions;
  delete state.endPhaseEffects;
  delete state.playDamage;
  delete state.freeCards;
  delete state.extraRanges;
  const turn =
    game
      .seatsFrom((state.turn + 1) % state.fighters.length)
      .find((seat) => !fighterAt(state.fighters, seat).dead) ?? state.turn;
  const next = nextTurn(game) ?? {
    turn,
    round: state.round + Number(turn <= state.turn),
  };
  if (
    game.rules.mode.roundLimit !== undefined &&
    next.round > game.rules.mode.roundLimit
  ) {
    game.finish("defeat", { kind: "roundLimit" });
    return;
  }
  state.lastTurn = state.turn;
  state.turnNumber = game.turnNumber + 1;
  state.turn = next.turn;
  state.round = next.round;
  game.phase("prepare");
  game.push({ kind: "advance" });
}

export function advance(game: Resolution) {
  const { state, rules } = game;
  const seat = state.turn;
  const player = fighterAt(state.fighters, seat);
  if (player.dead) {
    changeTurn(game);
    return;
  }
  switch (state.phase) {
    case "prepare":
      state.previous = undefined;
      state.penultimate = undefined;
      state.used = [];
      for (const { id, rule } of game.statuses(seat)) {
        const effect = rule?.beforeTurn;
        if (!effect) continue;
        if (effect !== "跳过回合") {
          game.push({ kind: "advance" });
          statusDamage(game, seat, id, effect, true);
          return;
        }
        clearStatus(game, seat, id);
        game.log({ kind: "skippedTurn", character: game.characterRef(seat) }, [
          seat,
        ]);
        changeTurn(game);
        return;
      }
      if (prepareGenerals(game, seat)) {
        game.push({ kind: "advance" });
        return;
      }
      player.ap = game.limit(seat, "AP");
      game.push({ kind: "advance" });
      if (game.phase("start")) {
        queueSkillTriggers(
          game,
          { 种类: "进入阶段", 角色: instanceId(game, seat), 阶段: "开始阶段" },
          game.seatsFrom(seat),
        );
      }
      break;
    case "start":
      game.push({ kind: "advance" });
      if (game.phase("judgment")) {
        for (const card of [...game.pile(seat, "判定区")].reverse()) {
          game.push({ kind: "delayed", seat, card });
        }
      }
      break;
    case "judgment": {
      if (!game.phase("draw")) beginPlay(game, seat);
      break;
    }
    case "draw":
      beginPlay(game, seat);
      break;
    case "play": {
      if (!game.phase("discard")) {
        game.push({ kind: "advance" });
        break;
      }
      if (!excessHand(game)) game.push({ kind: "advance" });
      break;
    }
    case "discard":
      player.ap = game.limit(seat, "AP");
      game.push({ kind: "advance" });
      if (game.phase("end")) {
        queueSkillTriggers(
          game,
          { 种类: "进入阶段", 角色: instanceId(game, seat), 阶段: "结束阶段" },
          game.seatsFrom(seat),
        );
        for (const effect of state.endPhaseEffects ?? []) {
          const target = seatOf(game, effect.角色);
          const fighter = fighterAt(state.fighters, target);
          if (fighter.dead) continue;
          if ("摸取牌" in effect) drawCards(game, target, effect.摸取牌);
          if ("增加生命点数" in effect) heal(game, target, effect.增加生命点数);
          if ("增加护盾点数" in effect)
            fighter.sp = Math.min(8, fighter.sp + effect.增加护盾点数);
        }
        delete state.endPhaseEffects;
        for (const [point, { 结束阶段: endPhase }] of Object.entries(
          rules.points,
        )) {
          if (!endPhase || !spendPoints(game, seat, point, endPhase.消耗))
            continue;
          const amount = endPhase.流失生命点数;
          fighterAt(game.state.fighters, seat).hp -= amount;
          game.log(
            {
              kind: "pointHpLost",
              point,
              amount,
              character: game.characterRef(seat),
            },
            [seat],
          );
          dying(game, seat);
        }
      }
      break;
    case "end":
      game.push({ kind: "nextTurn" });
      for (const target of game.seatsFrom(seat + 1).reverse()) {
        for (const { id, rule } of game.statuses(target).reverse())
          if (rule?.afterTurn)
            game.push({
              kind: "afterTurnStatus",
              seat: target,
              status: id,
            });
      }
      break;
    default:
      state.phase satisfies never;
  }
}

function beginPlay(game: Resolution, seat: Seat) {
  if (!game.phase("play")) {
    game.push({ kind: "advance" });
    return;
  }
  if (fighterAt(game.state.fighters, seat).dead) finishPlay(game);
  queueSkillTriggers(
    game,
    {
      种类: "进入阶段",
      角色: instanceId(game, seat),
      阶段: "出牌阶段",
    },
    game.seatsFrom(seat),
  );
}

export function finishPlay(game: Resolution) {
  const seat = game.state.turn;
  game.push({ kind: "advance" });
  queueSkillTriggers(
    game,
    {
      种类: "结束阶段",
      角色: instanceId(game, seat),
      阶段: "出牌阶段",
    },
    game.seatsFrom(seat),
  );
}

export function drawForTurn(game: Resolution, seat: Seat, count: number) {
  fighterAt(game.state.fighters, seat).ap -= count;
  drawCards(game, seat, count);
  if (!game.state.result) beginPlay(game, seat);
}

export function discardForTurn(game: Resolution, seat: Seat, cards: number[]) {
  game.log(
    {
      kind: "discarded",
      character: game.characterRef(seat),
      count: cards.length,
    },
    [seat],
    removeFromHand(game, seat, cards),
  );
  game.push({ kind: "advance" });
}
