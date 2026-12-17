import type { EffectContext, Event } from "../../data/dsl";
import { elementCodes } from "../../data/encoding";
import type { CardStep } from "../../data/language/card-effects";
import { applyAttribute } from "./attributes";
import type { Resolution } from "./core";
import { cardId, characterId, effectContext, readContext, seatOf } from "./dsl";
import { visionElement } from "./dsl-skills";
import { directCommand } from "./interpreter";
import { advanceProgram } from "./program";
import { isAttack } from "./rules";
import type { Card, Hit, Seat } from "./types";

export function applyCard(
  game: Resolution,
  seat: Seat,
  effect: CardStep[] | ((c: EffectContext) => void | Promise<void>),
  options: {
    card: Card;
    targets?: readonly Seat[];
    event?: Event;
    hit?: Hit;
  },
) {
  if (typeof effect === "function")
    return game.runDsl(effect, effectContext(game, seat, options));
  const { card, targets = [], event } = options;
  let cancelled = false;
  const self = characterId(game, seat);
  const fighter = game.state.fighters[seat];
  const operations = effect.flatMap((node) => {
    if (!("cases" in node)) return [node];
    const id =
      node.ref === "当前卡牌"
        ? cardId(card)
        : event?.种类 === "判定结果生效后"
          ? event.判定牌
          : undefined;
    if (!id) throw new Error("未绑定的判定牌");
    const face = readContext(game, seat, event, card).获取卡牌信息(id);
    return node.kind === "bySuit"
      ? node.cases[face.花色]
      : node.cases[face.颜色];
  });
  for (const node of operations) {
    if (node.kind === "firstTarget") {
      const target = targets[0];
      if (target === undefined) continue;
      advanceProgram(game, {
        kind: "resolving",
        program: card.kind,
        card,
        self,
        locals: [
          {
            kind: "character",
            name: "首名目标",
            value: characterId(game, target),
          },
        ],
        remaining: [node.body],
      });
      continue;
    }
    if (node.kind === "clearEventAura") {
      if (event?.种类 !== "附着元素后") throw new Error("缺少本次附着");
      if (fighter.aura === elementCodes[event.元素]) delete fighter.aura;
      continue;
    }
    if (node.kind === "removeTargets") {
      if (event?.种类 !== "成为锦囊牌目标后")
        throw new Error("缺少锦囊响应事件");
      const frame = [...game.state.stack]
        .reverse()
        .find(
          (f) => f.kind === "trickTargets" && cardId(f.card) === event.卡牌,
        );
      if (frame?.kind === "trickTargets")
        frame.targets = frame.targets.filter((t) => !targets.includes(t));
      continue;
    }
    if (node.kind === "cancelTarget") {
      cancelled = true;
      continue;
    }
    const ref = node.kind === "bindActor" ? node.binding : undefined;
    const who = event && "角色" in event ? event.角色 : undefined;
    if (ref === "事件角色" && !who) throw new Error("缺少响应角色");
    const ids =
      ref === "目标"
        ? targets.map((t) => characterId(game, t))
        : [ref === "事件角色" && who ? who : self];
    // 攻击效果同时压栈，按目标选择顺序结算。
    const steps = node.kind === "bindActor" ? node.body : [node];
    if (steps.some((op) => op.kind === "damage" || op.kind === "attach"))
      ids.reverse();
    for (const id of ids)
      for (const op of steps) {
        const command = directCommand(
          op,
          {
            self,
            locals: ref ? [{ name: ref, kind: "character", value: id }] : [],
          },
          {
            hp: fighter.hp,
            ap: fighter.ap,
            available: game.availableCards,
            playDamage: game.state.playDamage?.[seat] ?? 0,
          },
        );
        switch (command.kind) {
          case "damage": {
            const hit = {
              source: seat,
              target: seatOf(game, command.target),
              amount: command.count,
              card,
              element:
                command.element === "神之眼"
                  ? visionElement(game, seat)
                  : command.element && elementCodes[command.element],
            };
            if (isAttack(game.rules.cards[card.kind])) game.attack(hit);
            else game.damage(hit);
            break;
          }
          case "reduceDamage":
            if (!options.hit) throw new Error("缺少伤害响应");
            options.hit.amount -= command.count;
            break;
          default:
            applyAttribute(game, seatOf(game, command.target), command);
        }
      }
  }
  return cancelled;
}
