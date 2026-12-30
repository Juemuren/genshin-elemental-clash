import { equipmentZone } from "../query/card";
import type { Resolution } from "../resolution/core";
import { queueSkillTriggers } from "../resolution/triggers";
import { requireCardRule } from "../rules/rules";
import type { Card, Fighter, Seat, State } from "../types";
import { fighterAt, requireAt } from "../types";
import { cardId, characterId as instanceId } from "./zones";

export function shuffle<T>(state: Pick<State, "seed">, items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state.seed / 4294967296) * (i + 1));
    [items[i], items[j]] = [
      requireAt(items, j, "洗牌"),
      requireAt(items, i, "洗牌"),
    ];
  }
}

export function wingSlotCards(
  cards: readonly Card[],
  preferred?: Fighter["wingSlots"],
): [Card | undefined, Card | undefined] {
  const first = cards.find(({ id }) => id === preferred?.[0]);
  const second = cards.find(
    ({ id }) => id === preferred?.[1] && id !== first?.id,
  );
  const remaining = cards.filter(
    ({ id }) => id !== first?.id && id !== second?.id,
  );
  return [first ?? remaining.shift(), second ?? remaining.shift()];
}

export function equipCard(
  game: Resolution,
  seat: Seat,
  card: Card,
  replaceId?: number,
) {
  const template = requireCardRule(game.rules, card.kind, "查询装备").template;
  if (template?.类型 !== "装备牌" || !game.canEquip(seat, card)) return;
  const fighter = fighterAt(game.state.fighters, seat);
  fighter.piles[equipmentZone] ??= [];
  const equipment = fighter.piles[equipmentZone];
  const matching = equipment.filter(
    (entry) =>
      requireCardRule(game.rules, entry.kind, "查询装备").template?.子类型 ===
      template.子类型,
  );
  const isWing = template.子类型 === "翅膀牌";
  const replaced =
    matching.length >= (isWing ? 2 : 1)
      ? (matching.find((entry) => entry.id === replaceId) ?? matching[0])
      : undefined;
  if (isWing) {
    const slots = wingSlotCards(matching, fighter.wingSlots);
    const second = replaced ? slots[1]?.id === replaced.id : Boolean(slots[0]);
    slots[second ? 1 : 0] = card;
    fighter.wingSlots = [slots[0]?.id ?? null, slots[1]?.id ?? null];
  }
  if (replaced) {
    equipment.splice(equipment.indexOf(replaced), 1);
    discardCards(game, seat, [replaced]);
  }
  equipment.push(card);
  equipmentChanged(game, seat, card, "装备后");
  if (replaced) equipmentChanged(game, seat, replaced, "失去装备");
}

export function moveToDiscard(game: Resolution, cards: readonly Card[]) {
  const faces = cards.map(({ faceDown: _faceDown, ...face }) => face);
  game.state.discard.push(...faces);
  return faces;
}

export function discardCards(
  game: Resolution,
  seat: Seat,
  cards: readonly Card[],
  actor = seat,
) {
  if (!cards.length) return;
  const faces = moveToDiscard(game, cards);
  const character = game.characterRef(seat);
  const seats = actor === seat ? [seat] : [seat, actor];
  if (faces.length === 1 && faces[0])
    game.log({ kind: "discardedCard", character, face: faces[0] }, seats);
  else
    game.log(
      { kind: "discarded", character, count: faces.length },
      seats,
      faces,
    );
}

export function equipmentChanged(
  game: Resolution,
  seat: Seat,
  card: Card,
  种类: "装备后" | "失去装备",
) {
  const template = requireCardRule(game.rules, card.kind, "查询装备").template;
  if (template?.类型 !== "装备牌") return;
  for (const skill of [...template.技能].reverse()) {
    game.push({
      kind: "skillTrigger",
      seat,
      skill,
      event: { 种类, 角色: instanceId(game, seat), 卡牌: card.kind },
    });
  }
}

export function removeForUse(game: Resolution, seat: Seat, id: number) {
  const [fromHand] = removeFromHand(game, seat, [id]);
  if (fromHand) return fromHand;
  throw new Error(`找不到使用或打出的牌：${id}`);
}

export function placeInPile(
  game: Resolution,
  seat: Seat,
  name: string,
  card: Card,
) {
  const piles = fighterAt(game.state.fighters, seat).piles;
  piles[name] ??= [];
  piles[name].push(card);
}

export function giveCards(
  game: Resolution,
  seat: Seat,
  cards: readonly Card[],
) {
  fighterAt(game.state.fighters, seat).hand.push(...cards);
  if (cards.length)
    queueSkillTriggers(
      game,
      {
        种类: "牌移动后",
        角色: instanceId(game, seat),
        区域: "手牌区",
        牌: cards.map(cardId),
      },
      game.seatsFrom(seat),
    );
}

export function returnToDeck(
  game: Resolution,
  cards: readonly Card[],
  position: "top" | "bottom",
) {
  if (position === "top") game.state.deck.unshift(...cards);
  else game.state.deck.push(...cards);
}

export function takeCards(game: Resolution, count: number) {
  const state = game.state;
  if (state.deck.length + state.discard.length < count) {
    game.finish("draw", { kind: "deckExhausted" });
    return [];
  }
  if (state.deck.length < count) {
    shuffle(state, state.discard);
    state.deck.push(...state.discard.splice(0));
    game.log({ kind: "reshuffled" });
  }
  return state.deck.splice(0, count);
}

export function drawCards(
  game: Resolution,
  seat: Seat,
  count: number,
  source?: { skill: string; seat: Seat },
) {
  if (!count) return;
  const drawn = takeCards(game, count);
  if (drawn.length) {
    giveCards(game, seat, drawn);
    const character = game.characterRef(seat);
    if (source)
      game.log(
        {
          kind: "skillDraw",
          character: game.characterRef(source.seat),
          skill: source.skill,
          opponent: character,
          count: drawn.length,
        },
        [source.seat, seat],
      );
    else game.log({ kind: "drew", character, count: drawn.length }, [seat]);
  }
}

export function removeFromHand(game: Resolution, seat: Seat, ids: number[]) {
  const fighter = fighterAt(game.state.fighters, seat);
  const removed = fighter.hand.filter((card) => ids.includes(card.id));
  fighter.hand = fighter.hand.filter((card) => !ids.includes(card.id));
  game.state.discard.push(...removed);
  return removed;
}

export function discardHandAndEquipment(game: Resolution, seat: Seat) {
  discardCards(game, seat, fighterAt(game.state.fighters, seat).hand.splice(0));
  discardEquipment(game, seat);
}

export function discardEquipment(game: Resolution, seat: Seat) {
  delete fighterAt(game.state.fighters, seat).wingSlots;
  const equipment = fighterAt(game.state.fighters, seat).piles.装备区;
  if (equipment) {
    const removed = equipment.splice(0);
    discardCards(game, seat, removed);
    for (const card of removed) equipmentChanged(game, seat, card, "失去装备");
  }
}
