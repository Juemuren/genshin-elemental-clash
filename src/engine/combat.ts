import { elementCodes } from "../../data/encoding";
import { pass, type Resolution } from "./core";
import {
  cardAction,
  cardId,
  characterId,
  dodgeEvent,
  effectContext,
  guardEvent,
  locations,
  readContext,
  rescueEvent,
  targetsFor,
} from "./dsl";
import { activateSkill, queueSkillTriggers, runDslSkill } from "./dsl-skills";
import type {
  Answer,
  AnswerHandler,
  Card,
  GameMessage,
  Hit,
  Seat,
} from "./types";

function respond(
  game: Resolution,
  seat: Seat,
  title: GameMessage,
  cards: Card[],
  handler: AnswerHandler,
) {
  game.state.decision = {
    seat,
    title,
    handler,
    options: [
      ...cards.map((card) => ({
        id: String(card.id),
        responseCard: card.id,
        label: { kind: "card", face: card } as const,
      })),
      pass,
    ],
  };
}

export function attack(game: Resolution, hit: Hit) {
  const seat = hit.target;
  const eligible = game.canUseCards(seat) && !game.blocked(seat, "defense");
  const cards = eligible
    ? game.state.fighters[seat].hand.filter(
        (card) =>
          cardAction(game, seat, card, "打出", dodgeEvent(game, hit)) ||
          game.rules.cards[card.kind].respond?.whenAttacked?.cancelTarget,
      )
    : [];
  if (cards.length)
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
  game.log({
    kind: "attached",
    character: game.characterId(seat),
    element: incoming,
  });
  const reaction = previous && game.rules.reaction(previous, incoming);
  if (!previous || !reaction) {
    fighter.aura = incoming;
    return;
  }
  delete fighter.aura;
  game.log({ kind: "reacted", reaction: reaction.id });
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
}

export function beginHit(game: Resolution, hit: Hit) {
  const seat = hit.target;
  if (game.state.fighters[seat].dead || game.blocked(seat, "damage")) return;
  for (const { rule } of game.statuses(seat))
    hit.amount += rule?.boostDamage ?? 0;
  if (hit.element && !hit.noAura) {
    game.state.stack.push({ kind: "afterAttachment", hit });
    attach(game, hit, hit.element, false);
  } else afterAttachment(game, hit);
}

export function afterAttachment(game: Resolution, hit: Hit) {
  const seat = hit.target;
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
      点数: hit.amount,
      元素: hit.element ? elementalName(hit.element) : undefined,
    },
    [seat],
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
      ? fighter.hand.filter((card) => {
          if (fighter.ap < game.cost(seat, card)) return false;
          const use = cardAction(game, seat, card, "使用", event);
          if (use && "目标" in use && hit.source !== undefined) {
            const conditions = use.目标(readContext(game, seat, event, card));
            return (
              conditions.至少 <= 1 &&
              conditions.至多 >= 1 &&
              targetsFor(game, conditions).includes(hit.source)
            );
          }
          return !!game.rules.cards[card.kind].use?.duringDamage;
        })
      : [];
  if (hit.amount > 0 && cards.length) {
    respond(game, seat, { kind: "guardPrompt", amount: hit.amount }, cards, {
      kind: "guard",
      hit,
    });
  } else game.state.stack.push({ kind: "applyHit", hit });
}

export function applyHit(game: Resolution, hit: Hit) {
  if (hit.amount <= 0 || game.blocked(hit.target, "damage")) return;
  const seat = hit.target;
  for (const { id, rule } of game.statuses(seat)) {
    if (rule?.clearOnDamage !== undefined && hit.amount >= rule.clearOnDamage)
      game.clearStatus(seat, id);
  }
  const fighter = game.state.fighters[seat];
  const absorbed = Math.min(fighter.sp, hit.amount);
  fighter.sp -= absorbed;
  fighter.hp -= hit.amount - absorbed;
  game.log({
    kind: "damaged",
    character: game.characterId(seat),
    amount: hit.amount,
    damageType: hit.element ?? "physical",
  });
  dying(game, seat, hit.source);
}

export function dying(game: Resolution, seat: Seat, source?: Seat) {
  if (game.state.fighters[seat].hp > 0) return;
  for (const { id, rule } of game.statuses(seat)) {
    if (rule?.clearOnDying) game.clearStatus(seat, id);
  }
  game.log({ kind: "dying", character: game.characterId(seat) });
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
    ? game.state.fighters[responder].hand.filter((card) => {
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
    : [];
  if (cards.length) {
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
  switch (handler.kind) {
    case "modeChoice":
      game.rules.mode.choose?.(game, seat, action.option);
      break;
    case "effect":
      game.runEffect(handler, action);
      break;
    case "dslDecision": {
      if (skipped && decision.activationSkill) handler.run.declined = true;
      const cards = action.cards.map((id) => {
        const face = locations(game)
          .flatMap(({ cards }) => cards)
          .find((card) => card.id === id);
        if (!face) throw new Error("找不到已选牌");
        return cardId(face);
      });
      handler.run.results.push({ 选项: action.option, 牌: cards });
      runDslSkill(game, handler.run);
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
          handler.targets,
          action.option.startsWith("ap-")
            ? Number(action.option.split("-")[1])
            : undefined,
        );
      break;
    case "dodge":
      if (skipped) state.stack.push({ kind: "hit", hit: handler.hit });
      else {
        const [card] = game.remove(seat, [Number(action.option)]);
        const event = dodgeEvent(game, handler.hit);
        const response = cardAction(game, seat, card, "打出", event);
        if (response) {
          const hitFrame = { kind: "hit", hit: handler.hit } as const;
          state.stack.push(hitFrame);
          const cancel = () => {
            const index = state.stack.indexOf(hitFrame);
            if (index >= 0) state.stack.splice(index, 1);
          };
          game.runDsl(
            response.效果,
            effectContext(game, seat, { event, card, cancel }),
          );
        }
        game.log({
          kind: "dodged",
          character: game.characterId(seat),
          card: card.kind,
        });
      }
      break;
    case "guard":
      state.stack.push({ kind: "applyHit", hit: handler.hit });
      if (!skipped) {
        const [card] = game.remove(seat, [Number(action.option)]);
        const rule = game.rules.cards[card.kind];
        const event = guardEvent(game, handler.hit);
        const response = event && cardAction(game, seat, card, "使用", event);
        state.fighters[seat].ap -= game.cost(seat, card);
        if (response && handler.hit.source !== undefined)
          game.runDsl(
            response.效果,
            effectContext(game, seat, {
              event,
              card,
              hit: handler.hit,
              targets: [handler.hit.source],
            }),
          );
        else handler.hit.amount -= rule.use?.duringDamage?.reduce ?? 0;
        game.log({
          kind: "guarded",
          character: game.characterId(seat),
          card: card.kind,
        });
        for (const { rule } of game.statuses(seat))
          rule?.afterUse?.(game, seat);
      }
      break;
    case "rescue":
      if (skipped)
        nextRescuer(game, handler.target, handler.responder, handler.source);
      else {
        const [card] = game.remove(seat, [Number(action.option)]);
        const rule = game.rules.cards[card.kind];
        game.log({
          kind: "rescued",
          character: game.characterId(seat),
          card: card.kind,
        });
        const event = rescueEvent(game, handler.target);
        const response = cardAction(game, seat, card, "打出", event);
        if (response)
          game.runDsl(
            response.效果,
            effectContext(game, seat, { event, card }),
          );
        else game.heal(handler.target, rule.respond?.rescue?.amount ?? 0);
        if (game.pending || state.fighters[handler.target].hp <= 0)
          state.stack.push(handler);
      }
      break;
  }
}
