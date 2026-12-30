import { elementCodes } from "@gec/dsl/encoding";
import { reactionAt } from "@gec/dsl/language/elements";
import { resumeRelay } from "../actions/discard-relay";
import { pass, withPass } from "../actions/options";
import { payMaterials } from "../actions/payments";
import { cardConversions, convertedCard } from "../actions/skill-offers";
import { selectTargets } from "../actions/targets";
import { resumeAllocation, resumeSplit } from "../program/allocation";
import { applyCard } from "../program/card-program";
import {
  cardAction,
  dodgeEvent,
  guardEvent,
  readContext,
  rescueEvent,
  targetBounds,
  targetsFor,
} from "../program/dsl";
import { resumeDuel, resumeResponse } from "../program/response";
import {
  resumeChoice,
  resumeCost,
  resumeSelection,
  resumeTarget,
} from "../program/selection";
import { adjustedDamage, modifiedDamageElement } from "../query/modifiers";
import type { Resolution } from "../resolution/core";
import { queueSkillTriggers } from "../resolution/triggers";
import { activateSkill, runCardEffect } from "../rules/dsl-skills";
import { chooseMode, recordReaction } from "../rules/mode";
import { isAttack, requireCardRule } from "../rules/rules";
import { equipCard, removeForUse } from "../state/cards";
import { payForCard } from "../state/resources";
import { clearStatus } from "../state/status";
import { cardId, characterId, locations } from "../state/zones";
import type {
  Answer,
  AnswerHandler,
  Card,
  Frame,
  GameMessage,
  Hit,
  Seat,
} from "../types";
import { fighterAt } from "../types";
import { resolveDeath } from "./death";
import { statusDamage, transferDamage } from "./elements";

type ResponseCard = { card: Card; material?: number; skill?: string };

function responseChoices(
  game: Resolution,
  seat: Seat,
  mode: "使用" | "打出",
  matches: (card: Card) => unknown,
): ResponseCard[] | undefined {
  const cards = [
    ...fighterAt(game.state.fighters, seat)
      .hand.filter(matches)
      .map((card) => ({ card })),
    ...game.skillIds(seat).flatMap((skill) =>
      cardConversions(game, seat, skill, mode).flatMap(
        ({ cards, count, as }) =>
          count === 1
            ? cards.flatMap((material) => {
                const card = convertedCard(game, [material], as);
                return matches(card)
                  ? [{ card, material: material.id, skill }]
                  : [];
              })
            : [],
      ),
    ),
  ];
  // 空数组表示只允许跳过，undefined 表示不发起询问。
  return cards.length || game.rules.mode.concealResponses ? cards : undefined;
}

function respond(
  game: Resolution,
  seat: Seat,
  title: GameMessage,
  cards: ResponseCard[],
  handler: AnswerHandler,
) {
  const hit = "hit" in handler ? handler.hit : undefined;
  const seen = new Set<string>();
  function responseId({ card, material, skill }: ResponseCard) {
    if (material === undefined) return String(card.id);
    const id = `当作:${material}:${card.kind}`;
    // 首个选项沿用旧回放的编号，其它技能转换同一张牌时再区分来源。
    if (seen.has(id)) return `${id}:${skill}`;
    seen.add(id);
    return id;
  }
  game.waitFor({
    responseContext:
      hit?.card && hit.source !== undefined
        ? game.played(hit.source, [hit.target], hit.card)
        : undefined,
    seat,
    title,
    handler,
    options: withPass(
      cards.map((choice) => ({
        activationSkill: choice.skill,
        id: responseId(choice),
        responseCard: choice.material ?? choice.card.id,
        label: { kind: "card", face: choice.card } as const,
      })),
    ),
  });
}

export function attack(game: Resolution, hit: Hit) {
  if (hit.card && hit.source !== undefined) {
    game.push({ kind: "attackResponse", hit });
    queueSkillTriggers(
      game,
      {
        种类: "指定攻击牌目标后",
        来源: characterId(game, hit.source),
        目标: characterId(game, hit.target),
        卡牌: cardId(hit.card),
      },
      game.seatsFrom(hit.source),
    );
    return;
  }
  attackResponse(game, hit);
}

export function attackResponse(game: Resolution, hit: Hit) {
  const seat = hit.target;
  const eligible = game.canUseCards(seat) && !game.blocked(seat, "defense");
  const cards = eligible
    ? responseChoices(
        game,
        seat,
        "打出",
        (card) =>
          !hit.blockedResponses?.includes(card.kind) &&
          !!cardAction(game, seat, card, "打出", dodgeEvent(game, hit)),
      )
    : undefined;
  if (cards)
    respond(game, seat, { kind: "dodgePrompt" }, cards, { kind: "dodge", hit });
  else game.push({ kind: "hit", hit });
}

function elementalName(code: string) {
  return (Object.keys(elementCodes) as (keyof typeof elementCodes)[]).find(
    (element) => elementCodes[element] === code,
  );
}

export function attach(
  game: Resolution,
  hit: Hit,
  incoming: string,
  direct: boolean,
) {
  if (game.blocked(hit.target, "attachment")) return;
  game.push({
    kind: "applyAttachment",
    hit,
    element: incoming,
    direct,
  });
  const element = elementalName(incoming);
  if (element)
    queueSkillTriggers(
      game,
      {
        种类: "附着元素前",
        角色: characterId(game, hit.target),
        元素: element,
      },
      [hit.target],
    );
}

export function applyAttachment(
  game: Resolution,
  hit: Hit,
  incoming: string,
  direct: boolean,
) {
  const seat = hit.target;
  const fighter = fighterAt(game.state.fighters, seat);
  for (const { id, rule } of game.statuses(seat)) {
    const clear = rule?.clearOnElement;
    if (clear === "any" || clear?.includes(incoming))
      clearStatus(game, seat, id);
  }
  const previous = fighter.aura;
  if (previous === incoming) return;
  game.log(
    {
      kind: "attached",
      character: game.characterRef(seat),
      element: incoming,
    },
    [seat],
  );
  fighter.aura = incoming;
  if (previous)
    game.push({
      kind: "checkReaction",
      target: seat,
      source: hit.source,
      previous,
      incoming,
      direct,
    });
  const element = elementalName(incoming);
  if (!element) return;
  const event = {
    种类: "附着元素后",
    角色: characterId(game, seat),
    元素: element,
  } as const;
  queueSkillTriggers(game, event, [seat]);
  const cards = game.canUseCards(seat)
    ? responseChoices(game, seat, "打出", (card) =>
        cardAction(game, seat, card, "打出", event),
      )
    : undefined;
  if (cards)
    respond(game, seat, { kind: "auraResponse", element: incoming }, cards, {
      kind: "dslCard",
      event,
    });
}

export function checkReaction(
  game: Resolution,
  {
    target: seat,
    source,
    previous,
    incoming,
    direct,
  }: Extract<Frame, { kind: "checkReaction" }>,
) {
  const fighter = fighterAt(game.state.fighters, seat);
  if (fighter.aura !== incoming) {
    if (!fighter.aura) fighter.aura = previous;
    return;
  }
  const reaction = reactionAt(game.rules.reactions, previous, incoming);
  if (!reaction) return;
  delete fighter.aura;
  game.log(
    {
      kind: "reacted",
      character: game.characterRef(seat),
      reaction: reaction.name,
    },
    source === undefined ? [seat] : [seat, source],
  );
  recordReaction(game, source, seat, reaction.name);
  const stack = game.state.stack;
  const continuation = stack.at(-1);
  const bonus = direct ? undefined : reaction.bonus?.[incoming];
  if (bonus !== undefined && continuation?.kind === "afterAttachment")
    continuation.hit.amount += bonus;
  else {
    const reaction = {
      kind: "reaction" as const,
      target: seat,
      previous,
      incoming,
    };
    if (!direct && continuation?.kind === "afterAttachment")
      game.spliceFrames(stack.length - 1, 0, reaction);
    else game.push(reaction);
  }
  queueSkillTriggers(
    game,
    {
      种类: "发生元素反应后",
      角色: characterId(game, seat),
      反应: reaction.name,
    },
    game.seatsFrom(seat),
  );
}

export function beginHit(game: Resolution, hit: Hit) {
  const seat = hit.target;
  if (fighterAt(game.state.fighters, seat).dead || game.blocked(seat, "damage"))
    return;
  if (hit.source !== undefined)
    hit.element = modifiedDamageElement(game, hit.source, seat, hit.element);
  if (
    hit.source !== undefined &&
    game.state.restrictions?.some(
      (entry) =>
        entry.操作 === "造成伤害" &&
        entry.角色 === characterId(game, hit.source as Seat) &&
        (entry.对象 === undefined || entry.对象 === characterId(game, seat)),
    )
  )
    return;
  for (const { rule } of game.statuses(seat))
    hit.amount += rule?.boostDamage ?? 0;
  if (hit.element && !hit.noAura) {
    game.push({ kind: "afterAttachment", hit });
    attach(game, hit, hit.element, false);
  } else afterAttachment(game, hit);
}

export function afterAttachment(game: Resolution, hit: Hit) {
  const seat = hit.target;
  if (hit.source !== undefined) {
    const { adjustment } = game.modifiers(hit.source, {
      种类: "计算增加伤害",
      角色: characterId(game, seat),
      是攻击牌:
        !!hit.card && isAttack(requireCardRule(game.rules, hit.card.kind)),
    });
    hit.amount += Math.max(0, adjustment);
  }
  game.push({ kind: "defend", hit });
  queueSkillTriggers(
    game,
    {
      种类: "伤害结算前",
      角色: characterId(game, seat),
      来源:
        hit.source === undefined ? undefined : characterId(game, hit.source),
      点数: hit.amount,
      元素: hit.element ? elementalName(hit.element) : undefined,
    },
    game.seatsFrom(hit.source ?? seat),
  );
}

export function defend(game: Resolution, hit: Hit) {
  const seat = hit.target;
  const fighter = fighterAt(game.state.fighters, seat);
  const eligible =
    hit.source !== undefined &&
    game.canUseCards(seat) &&
    !game.blocked(seat, "defense");
  const event = guardEvent(game, hit);
  const cards =
    eligible && event
      ? responseChoices(game, seat, "使用", (card) => {
          if (
            fighter.ap < game.cost(seat, card) ||
            hit.blockedResponses?.includes(card.kind)
          )
            return false;
          const use = cardAction(game, seat, card, "使用", event);
          if (use && "目标" in use && hit.source !== undefined) {
            const conditions = selectTargets(
              use.目标,
              readContext(game, seat, event, card),
            );
            const { 最少, 最多 } = targetBounds(conditions);
            return (
              最少 <= 1 &&
              最多 >= 1 &&
              targetsFor(game, conditions).includes(hit.source)
            );
          }
          return false;
        })
      : undefined;
  if (hit.amount > 0 && cards && hit.source !== undefined) {
    respond(game, seat, { kind: "guardPrompt", amount: hit.amount }, cards, {
      kind: "guard",
      hit: { ...hit, source: hit.source },
    });
  } else game.push({ kind: "applyHit", hit });
}

export function applyHit(game: Resolution, hit: Hit) {
  const { amount, sources } = adjustedDamage(game, hit, hit.amount);
  if (amount !== hit.amount) {
    for (const { owner, skill } of sources)
      game.log(
        {
          kind: "skillActivated",
          character: game.characterRef(owner),
          skill,
        },
        [owner],
      );
  }
  hit.amount = amount;
  if (hit.amount <= 0 || game.blocked(hit.target, "damage")) return;
  const seat = hit.target;
  for (const { id, rule } of game.statuses(seat)) {
    if (rule?.clearOnDamage !== undefined && hit.amount >= rule.clearOnDamage)
      clearStatus(game, seat, id);
  }
  const fighter = fighterAt(game.state.fighters, seat);
  const shieldCost =
    hit.source === undefined
      ? 1
      : Math.max(
          1,
          1 +
            game.modifiers(hit.source, {
              种类: "计算每点伤害消耗护盾",
              角色: characterId(game, seat),
              是攻击牌:
                !!hit.card &&
                isAttack(requireCardRule(game.rules, hit.card.kind)),
            }).adjustment,
        );
  const absorbed = Math.min(Math.ceil(fighter.sp / shieldCost), hit.amount);
  fighter.sp = Math.max(0, fighter.sp - absorbed * shieldCost);
  fighter.hp -= hit.amount - absorbed;
  if (hit.source !== undefined && game.state.phase === "play") {
    game.state.playDamage ??= {};
    game.state.playDamage[hit.source] =
      (game.state.playDamage[hit.source] ?? 0) + hit.amount;
  }
  if (hit.receipt !== undefined) {
    game.state.damageDying ??= {};
    game.state.damageDying[hit.receipt] = fighter.hp <= 0;
  }
  game.log(
    {
      kind: "damaged",
      character: game.characterRef(seat),
      amount: hit.amount,
      damageType: hit.element ?? "physical",
    },
    hit.source === undefined ? [seat] : [seat, hit.source],
  );
  if (hit.element)
    for (const { id, rule } of game.statuses(seat))
      if (rule?.afterElementalDamage) transferDamage(game, id, hit);
  queueSkillTriggers(
    game,
    {
      种类: "伤害结算后",
      角色: characterId(game, seat),
      来源:
        hit.source === undefined ? undefined : characterId(game, hit.source),
      点数: hit.amount,
      卡牌: hit.card && cardId(hit.card),
      是攻击牌:
        !!hit.card && isAttack(requireCardRule(game.rules, hit.card.kind)),
    },
    game.seatsFrom(hit.source ?? seat),
  );
  dying(game, seat, hit.source);
}

export function dying(game: Resolution, seat: Seat, source?: Seat) {
  if (fighterAt(game.state.fighters, seat).hp > 0) return;
  for (const { id, rule } of game.statuses(seat)) {
    if (rule?.clearOnDying) clearStatus(game, seat, id);
  }
  game.log(
    {
      kind: "dying",
      status: game.rules.rescueStatus,
      character: game.characterRef(seat),
    },
    source === undefined ? [seat] : [seat, source],
  );

  game.push({
    kind: "rescue",
    target: seat,
    responder: seat,
    source,
  });
  queueSkillTriggers(game, rescueEvent(game, seat), game.seatsFrom(seat));
}

function nextRescuer(
  game: Resolution,
  target: Seat,
  responder: Seat,
  source?: Seat,
) {
  const order = game.seatsFrom(target);
  const next = order[order.indexOf(responder) + 1];
  if (next === undefined) resolveDeath(game, target, source);
  else
    game.push({
      kind: "rescue",
      target,
      responder: next,
      source,
    });
}

export function rescue(
  game: Resolution,
  target: Seat,
  responder: Seat,
  source?: Seat,
) {
  if (fighterAt(game.state.fighters, target).hp > 0) return;
  const cards = game.canUseCards(responder)
    ? responseChoices(game, responder, "打出", (card) => {
        return cardAction(
          game,
          responder,
          card,
          "打出",
          rescueEvent(game, target),
        );
      })
    : undefined;
  if (cards) {
    respond(
      game,
      responder,
      { kind: "rescuePrompt", character: game.characterId(target) },
      cards,
      {
        kind: "rescue",
        target,
        responder,
        source,
      },
    );
  } else nextRescuer(game, target, responder, source);
}

export function reply(
  game: Resolution,
  action: Answer,
  responder = game.state.decision?.seat,
) {
  const state = game.state;
  const decision = state.decision;
  if (!decision) return;
  game.clearDecision();
  const { handler, seat } = decision;
  const skipped = action.option === pass.id;
  const skill = decision.options.find(
    (o) => o.id === action.option,
  )?.activationSkill;
  function takeResponseCard() {
    if (action.option.startsWith("当作:")) {
      const [, id, as] = action.option.split(":");
      const material = locations(game)
        .flatMap(({ cards }) => cards)
        .find((card) => card.id === Number(id));
      if (!as || !material) throw new Error("找不到当作所用的牌");
      const materials = [material];
      payMaterials(game, seat, materials);
      const face = convertedCard(game, materials, as);
      const conversion = skill ? { skill, materials } : undefined;
      return { card: face, conversion };
    }
    return {
      card: removeForUse(game, seat, Number(action.option)),
      conversion: undefined,
    };
  }
  function takePlayedResponse() {
    const { card, conversion } = takeResponseCard();
    if (conversion)
      game.logConversion(
        {
          kind: "convertedResponse",
          character: game.characterRef(seat),
          ...conversion,
          face: card,
        },
        [seat],
      );
    return card;
  }
  switch (handler.kind) {
    case "replaceEquipment":
      equipCard(game, seat, handler.card, action.cards[0]);
      break;
    case "modeChoice":
      chooseMode(game, seat, action.option);
      break;

    case "alternate":
      resumeResponse(game, handler, action.option, action.cards);
      break;
    case "pickTarget":
      resumeTarget(game, handler, action.option);
      break;
    case "relayTarget":
      if (
        action.option !== "0" ||
        action.cards.length ||
        fighterAt(game.state.fighters, handler.target).dead
      )
        throw new Error("弃牌目标失效");
      game.push(handler.relay);
      break;
    case "relayChoice":
      resumeRelay(game, handler, action.option, action.cards);
      break;
    case "duel":
      if (responder === undefined || action.cards[0] === undefined)
        throw new Error("缺少拼点回答");
      resumeDuel(game, handler, responder, action.cards[0]);
      break;
    case "selection":
      resumeSelection(game, handler, action.option, action.cards);
      break;
    case "branchChoice":
      resumeChoice(game, seat, handler, action.option);
      break;
    case "discardCost":
      resumeCost(game, seat, handler, action.cards);
      break;
    case "split":
      resumeSplit(game, handler, action.option, action.cards);
      break;
    case "allocation":
      resumeAllocation(game, handler, action.cards);
      break;
    case "skillChoices": {
      if (skipped) break;
      const separator = action.option.indexOf("-");
      const index = Number(action.option.slice(0, separator));
      const choice = handler.choices[index];
      if (!choice || separator < 1) throw new Error("技能选项无效");
      // Re-evaluate the remaining costs and restrictions after this effect resolves.
      for (const frame of [...handler.pending].reverse()) {
        if (frame.skill !== choice.activationSkill) game.push(frame);
      }
      game.waitFor(choice);
      reply(game, { ...action, option: action.option.slice(separator + 1) });
      break;
    }
    case "dslSkill":
      if (!skipped)
        activateSkill(
          game,
          seat,
          handler.skill,
          action.option.startsWith("card-")
            ? [Number(action.option.slice(5))]
            : action.cards,
          handler.event,
          handler.targetOptions?.[action.option] ?? handler.targets,
          action.option.startsWith("ap-")
            ? Number(action.option.split("-")[1])
            : undefined,
        );
      break;
    case "dslCard":
      if (!skipped) {
        const card = takePlayedResponse();
        if (card) {
          if (!skill)
            game.log(
              {
                kind: "playedResponse",
                character: game.characterRef(seat),
                face: card,
              },
              [seat],
            );
          runCardEffect(game, seat, card, [], handler.event, true);
        }
      }
      break;
    case "trickResponse": {
      if (skipped) break;
      const option = handler.options.find(({ id }) => id === action.option);
      if (!option) break;
      const card = removeForUse(game, seat, option.card);
      if (!card) break;
      payForCard(game, seat, card);
      game.logUse(seat, [option.target], card);
      game.push({
        kind: "trickTargets",
        seat,
        card,
        targets: [option.target],
        cursor: 0,
        event: handler.event,
      });
      break;
    }
    case "dodge":
      if (skipped) game.push({ kind: "hit", hit: handler.hit });
      else {
        const card = takePlayedResponse();
        const event = dodgeEvent(game, handler.hit);
        const response = cardAction(game, seat, card, "打出", event);
        if (response && !applyCard(game, seat, response.效果, { event, card }))
          game.push({ kind: "hit", hit: handler.hit });
        if (!skill)
          game.log(
            {
              kind: "dodged",
              character: game.characterRef(seat),
              card: card.kind,
            },
            [seat],
            [card],
          );
      }
      break;
    case "guard":
      game.push({ kind: "applyHit", hit: handler.hit });
      if (!skipped) {
        const event = guardEvent(game, handler.hit);
        if (!event) throw new Error("防御响应缺少伤害来源");
        const { card, conversion } = takeResponseCard();
        const response = cardAction(game, seat, card, "使用", event);
        payForCard(game, seat, card);
        if (response)
          applyCard(game, seat, response.效果, {
            event,
            card,
            hit: handler.hit,
            targets: [handler.hit.source],
          });

        game.logUse(seat, [handler.hit.source], card, conversion);
        queueSkillTriggers(
          game,
          {
            种类: "使用手牌后",
            角色: characterId(game, seat),
            卡牌: cardId(card),
            名称: card.kind,
            响应来源: characterId(game, handler.hit.source),
          },
          game.seatsFrom(seat),
        );
        if (game.state.turn !== seat)
          for (const { id, rule } of game.statuses(seat))
            if (rule?.afterUse)
              statusDamage(game, seat, id, rule.afterUse, false);
      }
      break;
    case "rescue":
      if (skipped)
        nextRescuer(game, handler.target, handler.responder, handler.source);
      else {
        const card = takePlayedResponse();
        if (!skill)
          game.log(
            {
              kind: "rescued",
              character: game.characterRef(seat),
              card: card.kind,
            },
            [seat],
            [card],
          );
        const event = rescueEvent(game, handler.target);
        const response = cardAction(game, seat, card, "打出", event);
        if (response) applyCard(game, seat, response.效果, { event, card });

        if (fighterAt(state.fighters, handler.target).hp <= 0)
          game.push(handler);
      }
      break;
    default:
      handler satisfies never;
  }
}
