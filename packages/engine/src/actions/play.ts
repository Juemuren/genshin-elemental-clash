import { applyCard } from "../program/card-program";
import {
  cardAction,
  hasTargets,
  readContext,
  targetBounds,
  targetsFor,
} from "../program/dsl";
import type { Resolution } from "../resolution/core";
import { queueSkillTriggers } from "../resolution/triggers";
import { runCardEffect } from "../rules/dsl-skills";
import { requireCardRule } from "../rules/rules";
import {
  equipCard,
  placeInPile,
  removeForUse,
  wingSlotCards,
} from "../state/cards";
import { payForCard } from "../state/resources";
import { cardId, characterId as instanceId, locations } from "../state/zones";
import {
  type Action,
  type Card,
  type Frame,
  fighterAt,
  requireAt,
  type Seat,
} from "../types";
import { selectCards, withPass } from "./options";
import { payMaterials } from "./payments";
import { convertedCard } from "./skill-offers";
import { selectTargets } from "./targets";

export function play(
  game: Resolution,
  seat: Seat,
  action: Extract<Action, { kind: "play" }>,
  conversion?: { card: Card; materials: Card[]; skill: string },
) {
  const { target, targets = [target], cost } = action;
  const card =
    conversion?.card ??
    fighterAt(game.state.fighters, seat).hand.find(
      (card) => card.id === action.card,
    );
  if (!card) return;
  const use = cardAction(game, seat, card, "使用");
  if (conversion) payMaterials(game, seat, conversion.materials);
  else removeForUse(game, seat, action.card);
  const template = requireCardRule(game.rules, card.kind).template;
  if (template?.类型 !== "装备牌") payForCard(game, seat, card, cost);
  game.logUse(seat, targets, card, conversion);
  if (template?.类型 === "装备牌") {
    game.state.discard.pop();
    const matching = game
      .pile(seat, "装备区")
      .filter(
        (face) =>
          requireCardRule(game.rules, face.kind).template?.子类型 ===
          template.子类型,
      );
    const wings = template.子类型 === "翅膀牌";
    if (matching.length >= (wings ? 2 : 1)) {
      const preview = wings
        ? wingSlotCards(
            matching,
            fighterAt(game.state.fighters, seat).wingSlots,
          ).filter((face): face is Card => !!face)
        : matching;
      game.push({ kind: "afterPlay", seat, card });
      game.waitFor({
        seat,
        title: { kind: "selectCards" },
        handler: { kind: "replaceEquipment", card },
        preview,
        options: [
          {
            id: "replace",
            label: { kind: "confirmCardSelection" },
            selection: selectCards(preview, 1),
          },
        ],
      });
      return;
    }
    equipCard(game, seat, card);
  } else if (template?.类型 === "锦囊牌" && use) {
    game.push({
      kind: "trickTargets",
      seat,
      card,
      targets,
      cursor: 0,
    });
    return;
  } else if (use) {
    applyCard(game, seat, use.效果, { card, targets });
  }
  afterPlay(game, seat, card);
}

export function resolveTrickTargets(
  game: Resolution,
  frame: Extract<Frame, { kind: "trickTargets" }>,
) {
  const { state } = game;
  const { seat, card, targets } = frame;
  const remaining = targets.filter(
    (target) => !fighterAt(state.fighters, target).dead,
  );
  const event = {
    种类: "成为锦囊牌目标后",
    来源: instanceId(game, seat),
    卡牌: cardId(card),
    目标: remaining.map((target) => instanceId(game, target)),
  } as const;
  if (hasTargets(remaining)) {
    const seats = game.seatsFrom(seat);
    for (let index = frame.cursor; index < seats.length; index++) {
      const responder = requireAt(seats, index, "响应顺序");
      if (!game.canUseCards(responder)) continue;
      const choices = fighterAt(state.fighters, responder).hand.flatMap(
        (face) => {
          const template = requireCardRule(game.rules, card.kind).template;
          if (
            !game.permits(seat, {
              种类: "检查手牌响应",
              响应牌: face.kind,
              卡牌: {
                名称: card.kind,
                子类型: template?.子类型,
                是攻击牌: false,
              },
            })
          )
            return [];
          const use = cardAction(game, responder, face, "使用", event);
          if (
            !use ||
            game.cost(responder, face) > fighterAt(state.fighters, responder).ap
          )
            return [];
          const context = readContext(game, responder, event, face);
          const target = selectTargets(use.目标, context);
          const { 最少, 最多 } = targetBounds(target);
          if (最少 > 1 || 最多 < 1) return [];
          return targetsFor(game, target)
            .filter((recipient) => game.canBeTargeted(recipient, face.kind))
            .map((recipient) => ({
              id: `${face.id}-${recipient}`,
              card: face.id,
              responseCard: face.id,
              target: recipient,
              label: {
                kind: "playCardAtTarget",
                face,
                character: game.characterId(recipient),
              } as const,
            }));
        },
      );
      if (!choices.length && !game.rules.mode.concealResponses) continue;
      game.push({ ...frame, cursor: index + 1, targets: remaining });
      game.waitFor({
        seat: responder,
        title: { kind: "useTrickResponse" },
        responseContext: game.played(seat, remaining, card),
        handler: { kind: "trickResponse", event, options: choices },
        options: withPass(choices),
      });
      return;
    }
  }
  game.push({ kind: "afterPlay", seat, card });
  if (remaining[0] === undefined) return;
  if (
    requireCardRule(game.rules, card.kind).template?.子类型 === "延时锦囊牌"
  ) {
    const index = state.discard.findIndex((face) => face.id === card.id);
    if (index >= 0) state.discard.splice(index, 1);
    placeInPile(game, remaining[0], "判定区", { ...card, placedBy: seat });
  } else runCardEffect(game, seat, card, remaining, frame.event);
}

export function afterPlay(game: Resolution, seat: Seat, card: Card) {
  if (game.state.result) return;
  if (game.canUseSkills(seat)) {
    const event = {
      种类: "使用手牌后",
      角色: instanceId(game, seat),
      卡牌: cardId(card),
      上一张牌: game.state.previous && cardId(game.state.previous),
    } as const;
    queueSkillTriggers(game, event, game.seatsFrom(seat));
  }
  game.state.penultimate = game.state.previous;
  game.state.previous = card;
}

export function playConverted(
  game: Resolution,
  seat: Seat,
  action: Extract<Action, { kind: "skill"; 当作: string }>,
) {
  const available = locations(game).flatMap(({ cards }) => cards);
  const materials = action.cards
    .map((id) => available.find((card) => card.id === id))
    .filter((card): card is Card => !!card);
  const card = convertedCard(game, materials, action.当作);
  play(
    game,
    seat,
    {
      kind: "play",
      card: card.id,
      target: action.targets[0],
      targets: action.targets,
    },
    { card, materials, skill: action.skill },
  );
}
