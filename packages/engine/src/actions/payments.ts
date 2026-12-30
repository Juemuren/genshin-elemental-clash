import type { Payment, Zone } from "@gec/dsl";
import type { Resolution } from "../resolution/core";
import { queueSkillTriggers } from "../resolution/triggers";
import { requireCardRule } from "../rules/rules";
import {
  discardCards,
  equipCard,
  equipmentChanged,
  moveToDiscard,
} from "../state/cards";
import { cardId, characterId, locate, scoped, seatOf } from "../state/zones";
import type { Card, Seat } from "../types";
import { fighterAt } from "../types";

function zone(game: Resolution, name: Zone, seat?: Seat, pile = "角色牌上方") {
  switch (name) {
    case "牌堆":
      return game.state.deck;
    case "弃牌堆":
      return game.state.discard;
    case "手牌区":
    case "判定区":
    case "装备区":
    case "角色牌上方": {
      if (seat === undefined) throw new Error(`牌区缺少角色：${name}`);
      const fighter = fighterAt(game.state.fighters, seat);
      if (name === "手牌区") return fighter.hand;
      const key = name === "角色牌上方" ? pile : name;
      fighter.piles[key] ??= [];
      return fighter.piles[key];
    }
    default:
      return name satisfies never;
  }
}

function removeInstance(cards: Card[], id: string) {
  const index = cards.findIndex((card) => cardId(card) === id);
  const card = cards[index];
  if (!card) throw new Error(`待移除的牌不存在：${id}`);
  cards.splice(index, 1);
  return card;
}

export function pay(game: Resolution, seat: Seat, ...payments: Payment[]) {
  applyPayments(game, seat, payments, "discard");
}

export function payMaterials(game: Resolution, seat: Seat, materials: Card[]) {
  applyPayments(
    game,
    seat,
    [{ 种类: "弃置牌", 牌: materials.map(cardId) }],
    "conversion",
  );
}

function applyPayments(
  game: Resolution,
  seat: Seat,
  payments: Payment[],
  mode: "discard" | "conversion",
) {
  const cards = payments.flatMap((payment) =>
    payment.种类 === "弃置牌" ? payment.牌 : [],
  );
  const locationsByCard = cards.map((id) => locate(game, id));
  const ap = new Map<Seat, number>();
  for (const payment of payments) {
    if (payment.种类 !== "减少行动点数") continue;
    if (!Number.isSafeInteger(payment.点数) || payment.点数 < 0)
      throw new Error("无效的 AP 代价");
    const payer = seatOf(game, payment.角色);
    ap.set(payer, (ap.get(payer) ?? 0) + payment.点数);
  }
  if (
    new Set(cards).size !== cards.length ||
    locationsByCard.some(
      (location) =>
        !location || !("seat" in location) || location.seat !== seat,
    ) ||
    [...ap].some(([payer, amount]) => {
      const fighter = fighterAt(game.state.fighters, payer);
      return fighter.dead || fighter.ap < amount;
    })
  )
    throw new Error("无法支付效果代价");
  for (const [index, id] of cards.entries()) {
    const entry = locationsByCard[index];
    if (!entry) throw new Error(`找不到支付牌：${id}`);
    const face = removeInstance(entry.cards, id);
    if (mode === "conversion") moveToDiscard(game, [face]);
    else discardCards(game, seat, [face]);
    if ("seat" in entry && entry.name === "装备区")
      equipmentChanged(game, entry.seat, face, "失去装备");
  }
  for (const [payer, amount] of ap)
    fighterAt(game.state.fighters, payer).ap -= amount;
}

export function discardInstances(
  game: Resolution,
  seat: Seat,
  ids: readonly string[],
) {
  let count = 0;
  let owner = seat;
  const discarded: Card[] = [];
  for (const id of new Set(ids)) {
    const location = locate(game, id);
    if (!location || !("seat" in location)) continue;
    const card = removeInstance(location.cards, id);
    if (owner !== location.seat) {
      discardCards(game, owner, discarded, seat);
      discarded.length = 0;
      owner = location.seat;
    }
    discarded.push(card);
    if (location.name === "装备区")
      equipmentChanged(game, location.seat, card, "失去装备");
    count++;
  }
  discardCards(game, owner, discarded, seat);
  return count;
}
export function moveCards(
  game: Resolution,
  seat: Seat,
  skill: string | undefined,
  ...移动: (import("@gec/dsl").CardMove & {
    revealedCards?: readonly string[];
  })[]
) {
  const { state } = game;
  const seen = new Set<string>();
  const changes = 移动.map(({ 来源, 去向, revealedCards }) => {
    const seat =
      去向.持有者 === undefined ? undefined : seatOf(game, 去向.持有者);
    const target = zone(game, 去向.区域, seat, 去向.名称);
    const ids = "持有者" in 来源 ? scoped(game, 来源).map(cardId) : 来源;
    const cards = ids.map((id) => {
      const entry = locate(game, id);
      const face = entry?.cards.find((card) => cardId(card) === id);
      if (!entry || !face || seen.has(id))
        throw new Error("移动牌包含无效或重复的卡牌");
      seen.add(id);
      if (
        去向.区域 === "装备区" &&
        requireCardRule(game.rules, face.kind).template?.类型 !== "装备牌"
      )
        throw new Error("装备区只能移入装备牌");
      return { source: entry.cards, entry, face };
    });
    return { cards, target, seat, 去向, revealedCards };
  });
  for (const { cards } of changes) {
    for (const { source, entry, face } of cards) {
      source.splice(source.indexOf(face), 1);
      if ("seat" in entry && entry.name === "装备区")
        equipmentChanged(game, entry.seat, face, "失去装备");
    }
  }
  const actor = seat;
  for (const { cards, target, seat, 去向, revealedCards } of changes) {
    const faces = cards.map(({ face }): Card => {
      if (去向.区域 === "角色牌上方")
        return {
          ...face,
          faceDown: 去向.朝向 === "背面",
          placedBy: face.placedBy ?? actor,
        };
      const { faceDown: _faceDown, ...shown } = face;
      return shown;
    });
    if (去向.区域 === "装备区" && seat !== undefined) {
      for (const face of faces) {
        if (game.canEquip(seat, face)) equipCard(game, seat, face);
        else discardCards(game, actor, [face]);
      }
    } else if (去向.区域 === "弃牌堆") discardCards(game, actor, faces);
    else if (去向.位置 === "顶") target.unshift(...faces);
    else target.push(...faces);
    if (去向.区域 === "手牌区" && seat !== undefined) {
      const counts = new Map<Seat, number>();
      for (const { entry } of cards) {
        if ("seat" in entry && entry.seat !== seat)
          counts.set(entry.seat, (counts.get(entry.seat) ?? 0) + 1);
      }
      for (const [from, count] of counts)
        game.log(
          {
            kind: "gainedCardsFrom",
            character: game.characterRef(seat),
            opponent: game.characterRef(from),
            count,
          },
          [seat, from],
        );
    }
    if (skill && 去向.区域 === "角色牌上方" && faces.length) {
      const context = {
        character: game.characterRef(actor),
        opponent: game.characterRef(seat ?? actor),
        skill,
        pile: 去向.名称 ?? "角色牌上方",
      };
      game.log(
        去向.朝向 === "背面"
          ? { kind: "placedAboveHidden", ...context, count: faces.length }
          : { kind: "placedAbove", ...context, materials: faces },
        [actor, seat ?? actor],
      );
    }
    if (skill && 去向.区域 === "手牌区") {
      const gained = cards.filter(({ source }) => source === state.deck);
      const count = gained.length;
      const materials = gained
        .filter(({ face }) => revealedCards?.includes(cardId(face)))
        .map(({ face }) => face);
      if (count)
        game.log(
          {
            kind: "skillCardsGained",
            ...(materials.length ? { materials } : {}),
            character: game.characterRef(actor),
            opponent: game.characterRef(seat ?? actor),
            skill,
            count,
          },
          [actor, seat ?? actor],
        );
    }
    if (seat !== undefined && faces.length)
      queueSkillTriggers(
        game,
        {
          种类: "牌移动后",
          角色: characterId(game, seat),
          区域: 去向.区域,
          名称: 去向.名称,
          牌: faces.map(cardId),
        },
        game.seatsFrom(seat),
      );
  }
}
