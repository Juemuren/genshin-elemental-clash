import { other, pass, type Resolution } from "./core";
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
          game.rules.cards[card.kind].respond?.whenAttacked?.cancelTarget,
      )
    : [];
  if (cards.length)
    respond(game, seat, { kind: "dodgePrompt" }, cards, { kind: "dodge", hit });
  else game.state.stack.push({ kind: "hit", hit });
}

export function attach(
  game: Resolution,
  hit: Hit,
  incoming: string,
  direct: boolean,
) {
  const seat = hit.target;
  const fighter = game.state.fighters[seat];
  if (game.blocked(seat, "attachment")) return;
  for (const { id, rule } of game.statuses(seat)) {
    const clear = rule.clearOnElement;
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
  else
    game.state.stack.push({
      kind: "reaction",
      target: seat,
      previous,
      incoming,
    });
}

export function beginHit(game: Resolution, hit: Hit) {
  const seat = hit.target;
  if (game.state.fighters[seat].dead || game.blocked(seat, "damage")) return;
  for (const { rule } of game.statuses(seat))
    hit.amount += rule.boostDamage ?? 0;
  if (hit.element && !hit.noAura) attach(game, hit, hit.element, false);
  if (game.canUseSkills(seat)) {
    for (const skill of game.skills(seat)) {
      skill.beforeDefense?.(game, seat, hit);
      if (game.state.decision) return;
    }
  }
  game.state.stack.push({ kind: "defend", hit });
}

export function defend(game: Resolution, hit: Hit) {
  const seat = hit.target;
  const fighter = game.state.fighters[seat];
  const eligible =
    hit.source !== undefined &&
    game.canUseCards(seat) &&
    !game.blocked(seat, "defense");
  const cards = eligible
    ? fighter.hand.filter(
        (card) =>
          game.rules.cards[card.kind].use?.duringDamage &&
          fighter.ap >= game.cost(seat, card),
      )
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
    if (rule.clearOnDamage !== undefined && hit.amount >= rule.clearOnDamage)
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
  dying(game, seat);
}

export function dying(game: Resolution, seat: Seat) {
  if (game.state.fighters[seat].hp > 0) return;
  for (const { id, rule } of game.statuses(seat)) {
    if (rule.clearOnDying) game.clearStatus(seat, id);
  }
  game.log({ kind: "dying", character: game.characterId(seat) });
  if (game.skills(seat).some((skill) => skill.onDying?.(game, seat))) return;
  game.state.stack.push({ kind: "rescue", target: seat, responder: seat });
}

function nextRescuer(game: Resolution, target: Seat, responder: Seat) {
  if (target !== responder) game.die(target);
  else
    game.state.stack.push({
      kind: "rescue",
      target,
      responder: other(responder),
    });
}

export function rescue(game: Resolution, target: Seat, responder: Seat) {
  if (game.state.fighters[target].hp > 0) return;
  const cards = game.canUseCards(responder)
    ? game.state.fighters[responder].hand.filter((card) => {
        const rule = game.rules.cards[card.kind].respond?.rescue;
        return rule && (!rule.selfOnly || target === responder);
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
      },
    );
  } else nextRescuer(game, target, responder);
}

export function reply(game: Resolution, action: Answer) {
  const state = game.state;
  const decision = state.decision;
  if (!decision) return;
  delete state.decision;
  const { handler, seat } = decision;
  const skipped = action.option === pass.id;
  switch (handler.kind) {
    case "effect":
      game.runEffect(handler, action);
      break;
    case "dodge":
      if (skipped) state.stack.push({ kind: "hit", hit: handler.hit });
      else {
        const [card] = game.remove(seat, [Number(action.option)]);
        game.log({
          kind: "dodged",
          character: game.characterId(seat),
          card: card.kind,
        });
      }
      break;
    case "guard":
      if (!skipped) {
        const [card] = game.remove(seat, [Number(action.option)]);
        const rule = game.rules.cards[card.kind];
        state.fighters[seat].ap -= game.cost(seat, card);
        handler.hit.amount -= rule.use?.duringDamage?.reduce ?? 0;
        game.log({
          kind: "guarded",
          character: game.characterId(seat),
          card: card.kind,
        });
        for (const { rule } of game.statuses(seat)) rule.afterUse?.(game, seat);
      }
      state.stack.push({ kind: "applyHit", hit: handler.hit });
      break;
    case "rescue":
      if (skipped) nextRescuer(game, handler.target, handler.responder);
      else {
        const [card] = game.remove(seat, [Number(action.option)]);
        const rule = game.rules.cards[card.kind];
        game.log({
          kind: "rescued",
          character: game.characterId(seat),
          card: card.kind,
        });
        game.heal(handler.target, rule.respond?.rescue?.amount ?? 0);
        if (state.fighters[handler.target].hp <= 0) state.stack.push(handler);
      }
      break;
  }
}
