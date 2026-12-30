import type { Scope } from "@gec/dsl";
import type { CardZones, GameQuery } from "../resolution/core";
import type { Card, Seat } from "../types";
import { fighterAt } from "../types";

export const cardId = (card: Card) => card.instanceId ?? String(card.id);
export const characterId = (game: GameQuery, seat: Seat) =>
  fighterAt(game.state.fighters, seat).instanceId ?? String(seat);

export function seatOf(game: GameQuery, id: string) {
  const seat = game.seatsFrom().find((seat) => characterId(game, seat) === id);
  if (seat === undefined) throw new Error(`未知角色实例：${id}`);
  return seat;
}

type ZoneSource<Cards extends readonly Card[]> = Pick<
  GameQuery,
  "seatsFrom"
> & { readonly state: CardZones<Cards> };

export function locations<Cards extends readonly Card[]>(
  game: ZoneSource<Cards>,
) {
  return [
    { name: "牌堆", cards: game.state.deck },
    { name: "弃牌堆", cards: game.state.discard },
    ...game.seatsFrom().flatMap((seat) => [
      {
        seat,
        name: "手牌区",
        cards: fighterAt(game.state.fighters, seat).hand,
      },
      ...Object.entries(fighterAt(game.state.fighters, seat).piles).map(
        ([name, cards]) => ({ seat, name, cards }),
      ),
    ]),
  ];
}

export function instanceFace(game: GameQuery, id: string) {
  const face = locate(game, id)?.cards.find((c) => cardId(c) === id);
  if (!face) throw new Error("找不到牌实例");
  return face;
}
export function locate<Cards extends readonly Card[]>(
  game: ZoneSource<Cards>,
  id: string,
) {
  return locations(game).find(({ cards }) =>
    cards.some((card) => cardId(card) === id),
  );
}
export function scoped(game: GameQuery, scope: Scope) {
  const seat = seatOf(game, scope.持有者);
  return locations(game).flatMap((entry) => {
    const name =
      entry.name === "手牌区" ||
      entry.name === "装备区" ||
      entry.name === "判定区"
        ? entry.name
        : "角色牌上方";
    return "seat" in entry &&
      entry.seat === seat &&
      scope.区域列表.includes(name) &&
      (scope.名称 === undefined || entry.name === scope.名称)
      ? entry.cards
      : [];
  });
}
