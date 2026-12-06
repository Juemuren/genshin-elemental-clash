import {
  applyHit,
  attach,
  attack,
  beginHit,
  defend,
  reply,
  rescue,
} from "./combat";
import { isLegal, other, pass, Resolution, selectCards, shuffle } from "./core";
import type { Rulebook } from "./rules";
import {
  actionSchema,
  type Fighter,
  type Frame,
  type Offer,
  type Seat,
  type State,
  seats,
} from "./types";

export type { Action, Offer, State } from "./types";

function excessHand(state: State) {
  const { hand, hp, ap } = state.fighters[state.turn];
  return Math.max(0, hand.length - Math.max(0, hp + ap));
}

function playOffers(game: Resolution, seat: Seat): Offer[] {
  if (!game.canUseCards(seat)) return [];
  const player = game.state.fighters[seat];
  const living = seats.filter((target) => !game.state.fighters[target].dead);
  return player.hand.flatMap((card) => {
    const play = game.rules.cards[card.kind].use?.play;
    if (!play || player.ap < game.cost(seat, card)) return [];
    return living
      .filter((target) => play.canTarget(game, seat, target))
      .map(
        (target): Offer => ({
          key: `card-${card.id}-${target}`,
          label: { kind: "playCard", face: card },
          action: { kind: "play", card: card.id, target },
        }),
      );
  });
}

function offersFor(game: Resolution, seat: Seat): Offer[] {
  const { state, rules } = game;
  if (state.result || rules.mode.automatic[seat]) return [];
  const offers: Offer[] = [];
  if (state.round >= rules.mode.surrenderRound) {
    offers.push({
      key: "surrender",
      label: { kind: "surrender" },
      action: { kind: "surrender" },
    });
  }
  if (state.decision) {
    if (state.decision.seat === seat) {
      for (const option of state.decision.options) {
        offers.push({
          key: option.id,
          label: option.label,
          responseCard: option.responseCard,
          selection: option.selection,
          action: { kind: "answer", option: option.id, cards: [] },
        });
      }
    }
    return offers;
  }
  if (state.turn !== seat) return offers;
  const player = state.fighters[seat];
  if (state.phase === "draw") {
    for (let count = 0; count <= player.ap; count++) {
      offers.push({
        key: `draw-${count}`,
        label: count ? { kind: "draw", count } : { kind: "skipDraw" },
        action: { kind: "draw", count },
      });
    }
  }
  if (state.phase === "play") {
    offers.push({
      key: "end",
      label: { kind: "endPlay" },
      action: { kind: "end" },
    });
    offers.push(...playOffers(game, seat));
  }
  if (state.phase === "discard" && excessHand(state)) {
    offers.push({
      key: "discard",
      label: { kind: "confirmDiscard" },
      action: { kind: "discard", cards: [] },
      selection: selectCards(player.hand, excessHand(state)),
    });
  }
  if (game.canUseSkills(seat)) {
    for (const skill of game.skills(seat))
      offers.push(...(skill.offers?.(game, seat) ?? []));
  }
  return offers;
}

function changeTurn(game: Resolution) {
  const state = game.state;
  state.turn = other(state.turn);
  if (!state.turn) state.round++;
  game.phase("prepare");
  state.stack.push({ kind: "advance" });
}

function advance(game: Resolution) {
  const { state, rules } = game;
  const seat = state.turn;
  const player = state.fighters[seat];
  const automatic = rules.mode.automatic[seat];
  switch (state.phase) {
    case "prepare":
      state.previous = undefined;
      state.used = [];
      for (const { rule } of game.statuses(seat)) {
        const result = rule.beforeTurn?.(game, seat);
        if (result === "resume") return;
        if (result === "skip") {
          game.log({ kind: "skippedTurn", character: game.characterId(seat) });
          changeTurn(game);
          return;
        }
      }
      game.phase("start");
      player.ap = game.character(seat).ap;
      state.stack.push({ kind: "advance" });
      if (game.canUseSkills(seat)) {
        for (const skill of game.skills(seat)) {
          skill.onStart?.(game, seat);
          if (state.decision) break;
        }
      }
      break;
    case "start":
      game.phase("judgment");
      state.stack.push({ kind: "advance" });
      break;
    case "judgment":
      game.phase("draw");
      if (automatic) {
        game.phase("play");
        state.stack.push({ kind: "advance" });
      }
      break;
    case "play": {
      game.phase("discard");
      const excess = excessHand(state);
      if (automatic && excess) {
        game.remove(
          seat,
          player.hand.slice(0, excess).map((card) => card.id),
        );
        game.log({
          kind: "autoDiscard",
          character: game.characterId(seat),
          count: excess,
        });
      }
      if (automatic || !excess) state.stack.push({ kind: "advance" });
      break;
    }
    case "discard":
      game.phase("end");
      player.ap = game.character(seat).ap;
      state.stack.push({ kind: "advance" });
      rules.onEndPhase?.(game, seat);
      break;
    case "end":
      state.stack.push({ kind: "nextTurn" });
      for (const target of [other(seat), seat]) {
        for (const { rule } of game.statuses(target))
          rule.afterTurn?.(game, target);
      }
      break;
  }
}

function reveal(game: Resolution, frame: Extract<Frame, { kind: "judge" }>) {
  const [card] = game.take(1);
  if (!card) return;
  const { judgment, remaining } = frame;
  game.log({ kind: "judged", skill: judgment.skill, face: card });
  if (remaining > 1)
    game.state.stack.push({ ...frame, remaining: remaining - 1 });
  for (const seat of [judgment.seat, other(judgment.seat)]) {
    if (!game.canUseSkills(seat)) continue;
    for (const skill of game.skills(seat)) {
      skill.beforeJudgment?.(game, seat, judgment, card);
      if (game.state.decision) return;
    }
  }
  game.state.stack.push({ kind: "judgeResult", judgment, card });
}

function resolve(game: Resolution) {
  const { state, rules } = game;
  while (!state.result) {
    const decision = state.decision;
    if (decision) {
      if (!rules.mode.automatic[decision.seat]) return;
      const option =
        decision.options.find((entry) => entry.id === pass.id) ??
        decision.options[0];
      reply(game, {
        kind: "answer",
        option: option.id,
        cards: option.selection?.cards.slice(0, option.selection.count) ?? [],
      });
      continue;
    }
    const frame = state.stack.pop();
    if (!frame) return;
    switch (frame.kind) {
      case "advance":
        advance(game);
        break;
      case "nextTurn":
        changeTurn(game);
        break;
      case "attack":
        attack(game, frame.hit);
        break;
      case "hit":
        beginHit(game, frame.hit);
        break;
      case "defend":
        defend(game, frame.hit);
        break;
      case "applyHit":
        applyHit(game, frame.hit);
        break;
      case "reaction":
        rules
          .reaction(frame.previous, frame.incoming)
          ?.resolve?.(game, frame.target, frame.previous, frame.incoming);
        break;
      case "attach":
        attach(game, { target: frame.target, amount: 0 }, frame.element, true);
        break;
      case "rescue":
        rescue(game, frame.target, frame.responder);
        break;
      case "judge":
        reveal(game, frame);
        break;
      case "judgeResult":
        state.discard.push(frame.card);
        game.runEffect({
          kind: "effect",
          id: frame.judgment.result,
          seat: frame.judgment.seat,
          data: { card: frame.card, target: frame.judgment.target },
        });
        break;
      case "effect":
        game.runEffect(frame);
        break;
    }
  }
}

function play(game: Resolution, seat: Seat, id: number, target: Seat) {
  const [card] = game.remove(seat, [id]);
  game.state.fighters[seat].ap -= game.cost(seat, card);
  game.log({
    kind: "played",
    character: game.characterId(seat),
    target: game.characterId(target),
    face: card,
  });
  game.rules.cards[card.kind].use?.play?.resolve(game, seat, target);
  if (game.canUseSkills(seat))
    for (const skill of game.skills(seat)) skill.afterPlay?.(game, seat, card);
  game.state.previous = card;
}

export function createEngine(rules: Rulebook) {
  function fighter(character: string): Fighter {
    if (!Object.hasOwn(rules.characters, character))
      throw new Error(`Unknown character: ${character}`);
    const { hp, ap, skills } = rules.characters[character];
    return {
      character,
      hp,
      ap,
      sp: 0,
      hand: [],
      piles: {},
      statuses: [],
      counters: {},
      limited: skills.filter((id) => rules.skills[id].limited).length,
      dead: false,
    };
  }

  function start(characters: readonly [string, string], seed: number) {
    const state: State = {
      fighters: [fighter(characters[0]), fighter(characters[1])],
      seed: seed >>> 0,
      turn: 0,
      round: 1,
      phase: "prepare",
      deck: rules.makeDeck(),
      discard: [],
      stack: [{ kind: "advance" }],
      used: [],
      nextEvent: 1,
    };
    shuffle(state, state.deck);
    const game = new Resolution(state, rules);
    game.log({
      kind: "started",
      character: game.characterId(0),
      opponent: game.characterId(1),
    });
    for (const seat of seats) {
      if (!state.result) game.draw(seat, rules.mode.initialHand[seat]);
    }
    resolve(game);
    return { state, events: game.events };
  }

  function legalActions(state: State, seat: Seat = 0) {
    return offersFor(new Resolution(state, rules), seat);
  }

  function dispatch(state: State, input: unknown, seat: Seat = 0) {
    const parsed = actionSchema.safeParse(input);
    if (!parsed.success || !isLegal(legalActions(state, seat), parsed.data)) {
      return {
        ok: false as const,
        state,
        events: [],
        error: { kind: "illegalAction" } as const,
      };
    }
    const action = parsed.data;
    const next = structuredClone(state);
    const game = new Resolution(next, rules);
    switch (action.kind) {
      case "surrender":
        game.finish(rules.mode.defeat[seat], {
          kind: "surrendered",
          character: game.characterId(seat),
        });
        break;
      case "answer":
        reply(game, action);
        break;
      case "draw":
        next.fighters[seat].ap -= action.count;
        game.draw(seat, action.count);
        if (!next.result) game.phase("play");
        break;
      case "play":
        play(game, seat, action.card, action.target);
        break;
      case "skill":
        rules.skills[action.skill].activate?.(game, seat, action);
        break;
      case "discard":
        game.remove(seat, action.cards);
        game.log({ kind: "discarded", count: action.cards.length });
        next.stack.push({ kind: "advance" });
        break;
      case "end":
        next.stack.push({ kind: "advance" });
        break;
    }
    resolve(game);
    return { ok: true as const, state: next, events: game.events };
  }

  return { start, legalActions, dispatch };
}
