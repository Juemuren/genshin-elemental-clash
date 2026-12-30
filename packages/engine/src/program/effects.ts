import { elementCodes } from "@gec/dsl/encoding";
import type { Execution } from "@gec/dsl/runtime/program";
import { discardInstances, moveCards } from "../actions/payments";
import { visionElement } from "../query/modifiers";
import type { Resolution } from "../resolution/core";
import { queueAttack, queueDamage } from "../resolution/hits";
import { isAttack, requireCardRule } from "../rules/rules";
import {
  applyAttribute,
  setTurnDistance,
  skipPhases,
} from "../state/attributes";
import { drawCards, removeForUse, takeCards } from "../state/cards";
import { changePoints, heal } from "../state/resources";
import { cardId, instanceFace, seatOf } from "../state/zones";
import { fighterAt, type Seat } from "../types";
import { readContext } from "./dsl";
import type { Command } from "./interpreter";
import { enqueue } from "./queue";

type EffectCommand = Extract<
  Command,
  {
    kind:
      | "reveal"
      | "toDiscard"
      | "discard"
      | "gain"
      | "increaseDamage"
      | "reduceDamage"
      | "healTo"
      | "freeCards"
      | "extraRanges"
      | "restrictOthers"
      | "reduceHPLimit"
      | "reduceAPLimit"
      | "loseHp"
      | "endPhase"
      | "damage"
      | "skip"
      | "move"
      | "draw"
      | "blockResponses"
      | "boostAttack"
      | "infuseAttack"
      | "replaceJudgment"
      | "cancel"
      | "restrict"
      | "turnDistance"
      | "gainPoints"
      | "clearAura"
      | "clearStatuses"
      | "attach"
      | "status"
      | "restoreAP"
      | "heal"
      | "skipPhases"
      | "loseAP"
      | "shield";
  }
>;
export function applyEffect(
  game: Resolution,
  state: Execution,
  next: Execution,
  seat: Seat,
  command: EffectCommand,
) {
  const skill = state.card ? undefined : state.program;
  if (
    !(
      skill &&
      (command.kind === "attach" ||
        command.kind === "heal" ||
        command.kind === "healTo")
    ) &&
    command.kind !== "draw" &&
    command.kind !== "gain" &&
    command.kind !== "move" &&
    command.kind !== "toDiscard" &&
    command.kind !== "discard"
  )
    enqueue(game, next);
  switch (command.kind) {
    case "reveal":
      if (command.cards.length)
        game.log(
          {
            kind: "showCards",
            character: game.characterRef(seat),
            materials: command.cards.map((id) => instanceFace(game, id)),
          },
          [seat],
        );
      break;
    case "toDiscard":
      moveCards(game, seat, skill, {
        来源: command.cards,
        去向: { 区域: "弃牌堆" },
      });
      enqueue(game, next);
      break;
    case "discard":
      discardInstances(game, seat, command.cards);
      enqueue(game, next);
      break;
    case "gain":
      moveCards(game, seat, skill, {
        来源: command.cards,
        revealedCards: state.revealedCards,
        去向: { 区域: "手牌区", 持有者: command.target },
      });
      enqueue(game, next);
      break;
    case "increaseDamage":
    case "reduceDamage": {
      const victim =
        game.rules.skills[state.program]?.program?.时机 === "任意角色受到伤害前"
          ? state.locals.find(
              (l) => l.kind === "character" && l.name === "伤害目标",
            )
          : undefined;
      const target =
        victim?.kind === "character" ? seatOf(game, victim.value) : seat;
      const parent = [...game.state.stack]
        .reverse()
        .find((frame) => frame.kind === "defend");
      if (parent?.kind !== "defend" || parent.hit.target !== target)
        throw new Error("缺少对应的伤害帧");
      parent.hit.amount = Math.max(
        0,
        parent.hit.amount +
          (command.kind === "reduceDamage" ? -command.count : command.count),
      );
      break;
    }
    case "healTo":
      heal(
        game,
        seat,
        Math.max(0, command.value - fighterAt(game.state.fighters, seat).hp),
      );
      enqueue(game, next);
      break;
    case "freeCards":
    case "extraRanges": {
      const amounts = game.state[command.kind] ?? {};
      game.state[command.kind] = amounts;
      amounts[seat] = (amounts[seat] ?? 0) + command.count;
      break;
    }
    case "restrictOthers": {
      game.state.restrictions ??= [];
      for (const 角色 of readContext(game, seat).存活角色)
        if (角色 !== state.self)
          for (const 牌名 of command.cards)
            for (const 操作 of command.operations)
              game.state.restrictions.push({ 角色, 操作, 牌名 });
      break;
    }
    case "reduceHPLimit": {
      const f = fighterAt(game.state.fighters, seat);
      f.hpLimit = Math.max(0, game.limit(seat, "HP") - command.count);
      f.hp = Math.min(f.hp, f.hpLimit);
      if (f.hp <= 0) game.push({ kind: "dying", seat });
      break;
    }
    case "reduceAPLimit": {
      const f = fighterAt(game.state.fighters, seat);
      f.apLimit = Math.max(0, game.limit(seat, "AP") - command.count);
      f.ap = Math.min(f.ap, f.apLimit);
      break;
    }
    case "loseHp": {
      const f = fighterAt(game.state.fighters, seat);
      f.hp -= command.count;
      if (f.hp <= 0) game.push({ kind: "dying", seat });
      break;
    }
    case "endPhase":
      game.state.endPhaseEffects ??= [];
      game.state.endPhaseEffects.push(
        ...command.effects.map((effect) => ({ 角色: state.self, ...effect })),
      );
      break;
    case "damage": {
      const target = seatOf(game, command.target);
      let receipt: number | undefined;
      if ("notDying" in command) {
        receipt = game.state.damageSerial = (game.state.damageSerial ?? 0) + 1;
        game.push({
          kind: "damageReceipt",
          receipt,
          continuation: { ...next, remaining: [command.notDying] },
        });
      }
      if (!fighterAt(game.state.fighters, target).dead && command.count > 0) {
        const hit = {
          ...(receipt === undefined ? {} : { receipt }),
          ...(state.card ? { card: state.card } : {}),
          source: seatOf(game, command.source),
          target,
          amount: command.count,
          element:
            command.element === "神之眼"
              ? visionElement(game, seatOf(game, command.source))
              : command.element && elementCodes[command.element],
        };
        if (
          state.card &&
          isAttack(requireCardRule(game.rules, state.card.kind))
        )
          queueAttack(game, hit);
        else queueDamage(game, hit);
      }
      break;
    }
    case "skip":
      skipPhases(game, state.self, command.phase);
      break;
    case "move":
      moveCards(game, seat, skill, {
        来源: command.cards,
        去向: {
          区域: "角色牌上方",
          持有者: command.target,
          名称: command.pile,
          朝向: command.face,
        },
      });
      enqueue(game, next);
      break;
    case "draw": {
      const target = seatOf(game, command.target);
      drawCards(
        game,
        target,
        command.count,
        skill ? { skill, seat } : undefined,
      );
      enqueue(game, next);
      break;
    }
    case "blockResponses":
    case "boostAttack":
    case "infuseAttack": {
      const attack = game.state.stack.findLast(
        (frame) =>
          frame.kind === "attackResponse" &&
          frame.hit.card &&
          cardId(frame.hit.card) === state.attackCard,
      );
      if (attack?.kind !== "attackResponse") break;
      if (command.kind === "blockResponses")
        attack.hit.blockedResponses = [
          ...(attack.hit.blockedResponses ?? []),
          ...command.cards,
        ];
      else if (command.kind === "boostAttack")
        attack.hit.amount += command.amount;
      else
        attack.hit.element =
          command.element === "神之眼"
            ? visionElement(game, seat)
            : elementCodes[command.element];
      break;
    }
    case "replaceJudgment": {
      const judgment = game.state.stack.findLast(
        (frame) => frame.kind === "judgeResult",
      );
      if (!skill || judgment?.kind !== "judgeResult")
        throw new Error("缺少待替换的判定牌");
      const replacement =
        command.card === undefined
          ? takeCards(game, 1)[0]
          : fighterAt(game.state.fighters, seat).hand.find(
              (card) => cardId(card) === command.card,
            );
      if (!replacement) break;
      if (command.card !== undefined) {
        removeForUse(game, seat, replacement.id);
        game.state.discard.pop();
      }
      game.state.discard.push(judgment.card);
      judgment.card = replacement;
      game.log(
        {
          kind: "judgmentReplaced",
          character: game.characterRef(seat),
          skill,
          face: replacement,
        },
        [seat],
      );
      break;
    }
    case "cancel": {
      const kind =
        command.event === "附着元素前" ? "applyAttachment" : "defend";
      const index = game.state.stack.findLastIndex(
        (frame) => frame.kind === kind,
      );
      const frame = game.state.stack[index];
      if (!skill || frame?.kind !== kind || frame.hit.target !== seat)
        throw new Error("没有对应的待取消事件");
      game.spliceFrames(index, 1);
      if (kind === "defend")
        game.log(
          {
            kind: "damagePrevented",
            character: game.characterRef(seat),
            skill,
          },
          [seat],
        );
      break;
    }
    case "restrict":
      game.state.restrictions ??= [];
      game.state.restrictions.push({
        角色: command.target,
        ...command.rule,
        ...(command.rule.操作 === "造成伤害"
          ? { 操作: "造成伤害" as const, 对象: state.self }
          : {}),
        ...("对象" in command.rule && command.rule.对象 === "本技能"
          ? { 对象: state.program }
          : {}),
      });
      break;
    case "turnDistance":
      setTurnDistance(
        game,
        seat,
        skill,
        command.from,
        command.to,
        command.distance,
      );
      break;
    case "gainPoints":
      changePoints(
        game,
        seatOf(game, command.target),
        command.point,
        command.count,
      );
      break;
    case "clearAura":
    case "clearStatuses":
    case "attach":
    case "status":
    case "restoreAP":
    case "heal":
    case "skipPhases":
    case "loseAP":
    case "shield":
      applyAttribute(game, seatOf(game, command.target), command);
      if (skill && (command.kind === "attach" || command.kind === "heal"))
        enqueue(game, next);
      break;
    default:
      command satisfies never;
  }
}
