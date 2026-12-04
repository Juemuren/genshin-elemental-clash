import type { Resolution } from "../engine/core";
import { type CardRule, cardTargets } from "../engine/rules";
import type { Card, Seat } from "../engine/types";

export type { Card } from "../engine/types";

export type Suit = "club" | "spade" | "diamond" | "heart";
interface CardFace {
  suit: Suit;
  rank: number;
}

const black: Suit[] = ["club", "spade"];
const red: Suit[] = ["diamond", "heart"];
export const isBlack = (suit: string) => black.some((value) => value === suit);
const faces = (suits: Suit[], ranks: number[]): CardFace[] =>
  suits.flatMap((suit) => ranks.map((rank) => ({ suit, rank })));

function attack(game: Resolution, seat: Seat, target: Seat, element?: string) {
  game.state.stack.push({
    kind: "attack",
    hit: { source: seat, target, amount: 1, element },
  });
}

export const cards = {
  attack: {
    cost: 1,
    attack: true,
    play: { canTarget: cardTargets.opponentInRange, resolve: attack },
    faces: faces(black, [4, 5, 6, 7, 8, 9, 10, 11, 12]),
  },
  elemental: {
    cost: 2,
    attack: true,
    play: {
      canTarget: cardTargets.opponentInRange,
      resolve: (game, seat, target) =>
        attack(game, seat, target, game.character(seat).element),
    },
    faces: faces(red, [5, 6, 7, 8, 9]),
  },
  block: {
    cost: 1,
    defense: { reduce: 1 },
    faces: [...faces(black, [2, 3, 13]), ...faces(red, [2, 3, 4, 10])],
  },
  dodge: {
    cost: 2,
    defense: { dodge: true, reduce: 2 },
    faces: faces(red, [1, 2, 3, 4, 11, 12]),
  },
  smoked: {
    cost: 1,
    play: {
      canTarget: cardTargets.self,
      resolve: (game, _seat, target) => game.restoreAP(target, 3),
    },
    rescue: { amount: 1, selfOnly: true },
    faces: faces(["spade"], [3, 4, 5, 6, 7, 8, 9, 10]),
  },
  sweet: {
    cost: 1,
    play: {
      canTarget: cardTargets.self,
      resolve: (game, _seat, target) => game.heal(target, 1),
    },
    rescue: { amount: 1 },
    faces: faces(["heart"], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
  },
} satisfies Record<
  string,
  CardRule & {
    faces: CardFace[];
  }
>;

export type CardKind = keyof typeof cards;
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const kind of Object.keys(cards) as CardKind[]) {
    for (const face of cards[kind].faces) {
      deck.push({ id: deck.length + 1, kind, ...face });
    }
  }
  return deck;
}
