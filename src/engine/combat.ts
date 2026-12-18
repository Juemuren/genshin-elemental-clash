import { elementCodes } from "../../data/encoding";
import { reactionAt } from "../../data/language/elements";
import { applyCard } from "./card-program";
import { pass, type Resolution, withPass } from "./core";
import { resumeRelay } from "./discard-relay";
import {
  cardAction,
  cardId,
  characterId,
  dodgeEvent,
  guardEvent,
  locations,
  pay,
  readContext,
  rescueEvent,
  targetBounds,
  targetsFor,
} from "./dsl";
import {
  activateSkill,
  cardConversions,
  convertedCard,
  modifiedDamageElement,
  queueSkillTriggers,
  runCardEffect,
  runDslSkill,
} from "./dsl-skills";
import { statusDamage, transferDamage } from "./elements";
import { resume } from "./journal";
import { chooseMode, recordReaction } from "./mode";
import {
  resumeAllocation,
  resumeChoice,
  resumeCost,
  resumeResponse,
  resumeSelection,
  resumeSplit,
  resumeTarget,
} from "./program";
import { isAttack } from "./rules";
import { selectTargets } from "./targets";
import type {
  Answer,
  AnswerHandler,
  Card,
  GameMessage,
  Hit,
  Seat,
} from "./types";

type ResponseCard = { card: Card; material?: number };

function responseChoices(
  game: Resolution,
  seat: Seat,
  mode: "使用" | "打出",
  matches: (card: Card) => unknown,
): ResponseCard[] | undefined {
  const cards = [
    ...game.state.fighters[seat].hand.filter(matches).map((card) => ({ card })),
    ...game.skillIds(seat).flatMap((skill) =>
      cardConversions(game, seat, skill, mode).flatMap(
        ({ cards, count, as }) =>
          count === 1
            ? cards.flatMap((material) => {
                const card = convertedCard(game, [material], as);
                return matches(card) ? [{ card, material: material.id }] : [];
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
  game.state.decision = {
    responseContext:
      hit?.card && hit.source !== undefined
        ? game.played(hit.source, [hit.target], hit.card)
        : undefined,
    responseSeats:
      hit?.card && hit.source !== undefined
        ? [hit.source, hit.target]
        : undefined,
    seat,
    title,
    handler,
    options: withPass(
      cards.map(({ card, material }) => ({
        id:
          material === undefined
            ? String(card.id)
            : `当作:${material}:${card.kind}`,
        responseCard: material ?? card.id,
        label: { kind: "card", face: card } as const,
      })),
    ),
  };
}

export function attack(game: Resolution, hit: Hit) {
  if (hit.card && hit.source !== undefined) {
    game.state.stack.push({ kind: "attackResponse", hit });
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
          (cardAction(game, seat, card, "打出", dodgeEvent(game, hit)) ||
            game.rules.cards[card.kind].respond?.whenAttacked?.cancelTarget),
      )
    : undefined;
  if (cards)
    respond(game, seat, { kind: "dodgePrompt" }, cards, { kind: "dodge", hit });
  else game.state.stack.push({ kind: "hit", hit });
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
  game.state.stack.push({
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
  const fighter = game.state.fighters[seat];
  for (const { id, rule } of game.statuses(seat)) {
    const clear = rule?.clearOnElement;
    if (clear === "any" || clear?.includes(incoming))
      game.clearStatus(seat, id);
  }
  const previous = fighter.aura;
  if (previous === incoming) return;
  game.log(
    {
      kind: "attached",
      character: game.characterId(seat),
      element: incoming,
    },
    [seat],
  );
  const reaction =
    previous && reactionAt(game.rules.reactions, previous, incoming);
  const element = elementalName(incoming);
  const notify = () => {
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
  };
  if (!previous || !reaction) {
    fighter.aura = incoming;
    notify();
    return;
  }
  delete fighter.aura;
  game.log(
    { kind: "reacted", reaction: reaction.name },
    hit.source === undefined ? [seat] : [seat, hit.source],
  );
  recordReaction(game, hit.source, seat, reaction.name);
  const bonus = direct ? undefined : reaction.bonus?.[incoming];
  if (bonus !== undefined) hit.amount += bonus;
  else {
    const stack = game.state.stack;
    const continuation = stack.at(-1);
    const reaction = {
      kind: "reaction" as const,
      target: seat,
      previous,
      incoming,
    };
    if (!direct && continuation?.kind === "afterAttachment")
      stack.splice(stack.length - 1, 0, reaction);
    else stack.push(reaction);
  }
  notify();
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
  if (game.state.fighters[seat].dead || game.blocked(seat, "damage")) return;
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
    game.state.stack.push({ kind: "afterAttachment", hit });
    attach(game, hit, hit.element, false);
  } else afterAttachment(game, hit);
}

export function afterAttachment(game: Resolution, hit: Hit) {
  const seat = hit.target;
  if (hit.source !== undefined) {
    const { adjustment } = game.modifiers(hit.source, {
      种类: "计算增加伤害",
      角色: characterId(game, seat),
      是攻击牌: !!hit.card && isAttack(game.rules.cards[hit.card.kind]),
    });
    hit.amount += Math.max(0, adjustment);
  }
  if (game.canUseSkills(seat)) {
    for (const skill of game.skills(seat)) {
      skill.beforeDefense?.(game, seat, hit);
      if (game.state.decision) return;
    }
  }
  game.state.stack.push({ kind: "defend", hit });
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
  const fighter = game.state.fighters[seat];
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
          return !!game.rules.cards[card.kind].use?.duringDamage;
        })
      : undefined;
  if (hit.amount > 0 && cards) {
    respond(game, seat, { kind: "guardPrompt", amount: hit.amount }, cards, {
      kind: "guard",
      hit,
    });
  } else game.state.stack.push({ kind: "applyHit", hit });
}

export function adjustedDamage(game: Resolution, hit: Hit, amount: number) {
  const { adjustment, override, sources } = game.modifiers(hit.target, {
    种类: "计算伤害",
    角色: characterId(game, hit.target),
    来源: hit.source === undefined ? undefined : characterId(game, hit.source),
    点数: amount,
  });
  return { amount: Math.max(0, override ?? amount + adjustment), sources };
}

export function applyHit(game: Resolution, hit: Hit) {
  const { amount, sources } = adjustedDamage(game, hit, hit.amount);
  if (amount !== hit.amount) {
    for (const { owner, skill } of sources)
      game.log(
        {
          kind: "skillActivated",
          character: game.characterId(owner),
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
      game.clearStatus(seat, id);
  }
  const fighter = game.state.fighters[seat];
  const shieldCost =
    hit.source === undefined
      ? 1
      : Math.max(
          1,
          1 +
            game.modifiers(hit.source, {
              种类: "计算每点伤害消耗护盾",
              角色: characterId(game, seat),
              是攻击牌: !!hit.card && isAttack(game.rules.cards[hit.card.kind]),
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
      character: game.characterId(seat),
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
      是攻击牌: !!hit.card && isAttack(game.rules.cards[hit.card.kind]),
    },
    game.seatsFrom(hit.source ?? seat),
  );
  dying(game, seat, hit.source);
}

export function dying(game: Resolution, seat: Seat, source?: Seat) {
  if (game.state.fighters[seat].hp > 0) return;
  for (const { id, rule } of game.statuses(seat)) {
    if (rule?.clearOnDying) game.clearStatus(seat, id);
  }
  game.log(
    {
      kind: "dying",
      status: game.rules.rescueStatus,
      character: game.characterId(seat),
    },
    source === undefined ? [seat] : [seat, source],
  );
  if (game.skills(seat).some((skill) => skill.onDying?.(game, seat))) return;
  game.state.stack.push({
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
  if (next === undefined) game.die(target, source);
  else
    game.state.stack.push({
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
  if (game.state.fighters[target].hp > 0) return;
  const cards = game.canUseCards(responder)
    ? responseChoices(game, responder, "打出", (card) => {
        const rule = game.rules.cards[card.kind].respond?.rescue;
        return (
          cardAction(
            game,
            responder,
            card,
            "打出",
            rescueEvent(game, target),
          ) ||
          (rule && (!rule.selfOnly || target === responder))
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

export function reply(game: Resolution, action: Answer) {
  const state = game.state;
  const decision = state.decision;
  if (!decision) return;
  delete state.decision;
  const { handler, seat } = decision;
  const skipped = action.option === pass.id;
  function takeResponseCard() {
    if (action.option.startsWith("当作:")) {
      const [, id, as] = action.option.split(":");
      const material = locations(game)
        .flatMap(({ cards }) => cards)
        .find((card) => card.id === Number(id));
      if (!material) throw new Error("找不到当作所用的牌");
      pay(game, seat, { 种类: "弃置牌", 牌: [cardId(material)] });
      return convertedCard(game, [material], as);
    }
    return game.removeForUse(seat, Number(action.option));
  }
  switch (handler.kind) {
    case "replaceEquipment":
      game.equip(seat, handler.card, action.cards[0]);
      break;
    case "modeChoice":
      chooseMode(game, seat, action.option);
      break;
    case "effect":
      game.runEffect(handler, action);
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
        game.state.fighters[handler.target].dead
      )
        throw new Error("弃牌目标失效");
      game.state.stack.push(handler.relay);
      break;
    case "relayChoice":
      resumeRelay(game, handler, action.option, action.cards);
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
    case "dslDecision": {
      const cards = action.cards.map((id) => {
        const face = locations(game)
          .flatMap(({ cards }) => cards)
          .find((card) => card.id === id);
        if (!face) throw new Error("找不到已选牌");
        return cardId(face);
      });
      const run = resume(handler.continuation, {
        选项: action.option,
        牌: cards,
      });
      if (skipped && decision.activationSkill) run.declined = true;
      runDslSkill(game, run);
      break;
    }
    case "skillChoices": {
      if (skipped) break;
      const separator = action.option.indexOf("-");
      const index = Number(action.option.slice(0, separator));
      // Re-evaluate the remaining costs and restrictions after this effect resolves.
      for (const frame of [...handler.pending].reverse()) {
        if (frame.skill !== handler.choices[index].activationSkill)
          state.stack.push(frame);
      }
      state.decision = handler.choices[index];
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
        const card = takeResponseCard();
        if (card) {
          game.log(
            {
              kind: "playedResponse",
              character: game.characterId(seat),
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
      const card = game.removeForUse(seat, option.card);
      if (!card) break;
      game.payForCard(seat, card);
      game.log(game.played(seat, [option.target], card), [seat, option.target]);
      state.stack.push({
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
      if (skipped) state.stack.push({ kind: "hit", hit: handler.hit });
      else {
        const card = takeResponseCard();
        const event = dodgeEvent(game, handler.hit);
        const response = cardAction(game, seat, card, "打出", event);
        if (response && !applyCard(game, seat, response.效果, { event, card }))
          state.stack.push({ kind: "hit", hit: handler.hit });
        game.log(
          {
            kind: "dodged",
            character: game.characterId(seat),
            card: card.kind,
          },
          [seat],
          [card],
        );
      }
      break;
    case "guard":
      state.stack.push({ kind: "applyHit", hit: handler.hit });
      if (!skipped) {
        const card = takeResponseCard();
        const rule = game.rules.cards[card.kind];
        const event = guardEvent(game, handler.hit);
        const response = event && cardAction(game, seat, card, "使用", event);
        game.payForCard(seat, card);
        if (response && handler.hit.source !== undefined)
          applyCard(game, seat, response.效果, {
            event,
            card,
            hit: handler.hit,
            targets: [handler.hit.source],
          });
        else handler.hit.amount -= rule.use?.duringDamage?.reduce ?? 0;
        game.log(
          {
            kind: "guarded",
            character: game.characterId(seat),
            card: card.kind,
          },
          [seat],
          [card],
        );
        queueSkillTriggers(
          game,
          {
            种类: "使用手牌后",
            角色: characterId(game, seat),
            卡牌: cardId(card),
            名称: card.kind,
            响应来源:
              handler.hit.source === undefined
                ? undefined
                : characterId(game, handler.hit.source),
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
        const card = takeResponseCard();
        const rule = game.rules.cards[card.kind];
        game.log(
          {
            kind: "rescued",
            character: game.characterId(seat),
            card: card.kind,
          },
          [seat],
          [card],
        );
        const event = rescueEvent(game, handler.target);
        const response = cardAction(game, seat, card, "打出", event);
        if (response) applyCard(game, seat, response.效果, { event, card });
        else game.heal(handler.target, rule.respond?.rescue?.amount ?? 0);
        if (game.hasWork || state.fighters[handler.target].hp <= 0)
          state.stack.push(handler);
      }
      break;
    default:
      handler satisfies never;
  }
}
