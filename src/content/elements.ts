import type { reactionTemplates } from "../../data/templates/reactions";
import type { StatusName } from "../../data/templates/statuses";
import type { Resolution } from "../engine/core";
import type { ReactionRule as EngineReactionRule } from "../engine/rules";
import type { Seat } from "../engine/types";

type ReactionId = keyof typeof reactionTemplates;
type ReactionRule = EngineReactionRule & { id: ReactionId };

export const elements = [
  "pyro",
  "hydro",
  "ameno",
  "electro",
  "dendro",
  "cryo",
  "geo",
] as const;
export type Element = (typeof elements)[number];

export function elementalDamage(
  game: Resolution,
  target: Seat,
  amount: number,
  element: string,
) {
  game.state.stack.push({
    kind: "hit",
    hit: { target, amount, element, noAura: true },
  });
}

const status = (id: ReactionId, name: StatusName): ReactionRule => ({
  id,
  resolve: (game, target) => game.status(target, name),
});
const bonus = (
  id: ReactionId,
  amounts: Record<string, number>,
): ReactionRule => ({
  id,
  bonus: amounts,
  resolve: (game, target, _previous, incoming) =>
    elementalDamage(game, target, 1, incoming),
});
const neighbors = (game: Resolution, seat: Seat) =>
  game
    .seatsFrom(seat)
    .filter(
      (target) =>
        target !== seat &&
        !game.state.fighters[target].dead &&
        game.distance(seat, target) === 1,
    );

const spread: ReactionRule = {
  id: "swirl",
  resolve(game, target, previous, incoming) {
    const element = incoming === "ameno" ? previous : incoming;
    for (const neighbor of neighbors(game, target).reverse())
      game.state.stack.push({ kind: "attach", target: neighbor, element });
  },
};
const petrify: ReactionRule = {
  id: "petrify",
  resolve(game, target, previous, incoming) {
    game.state.fighters[target].aura = incoming === "geo" ? previous : incoming;
    game.status(target, "石化状态");
  },
};

const reactions: Partial<Record<string, ReactionRule>> = {
  "hydro+pyro": bonus("vaporize", { hydro: 2, pyro: 1 }),
  "cryo+pyro": bonus("melt", { cryo: 1, pyro: 2 }),
  "electro+hydro": {
    id: "electroCharged",
    resolve(game, target) {
      for (const neighbor of neighbors(game, target).reverse())
        elementalDamage(game, neighbor, 1, "electro");
    },
  },
  "electro+pyro": {
    id: "overload",
    resolve: (game, target) => elementalDamage(game, target, 2, "pyro"),
  },
  "cryo+electro": {
    id: "superconduct",
    resolve: (game, target) => {
      game.state.fighters[target].sp = 0;
      game.discardEquipment(target);
    },
  },
  "cryo+hydro": status("freeze", "冻结状态"),
  "dendro+hydro": {
    id: "bloom",
    resolve(game, target) {
      const fighter = game.state.fighters[target];
      fighter.ap = 0;
      game.remove(
        target,
        fighter.hand.map((card) => card.id),
      );
    },
  },
  "cryo+dendro": status("dormant", "休眠状态"),
  "dendro+electro": status("quicken", "激发状态"),
  "dendro+pyro": status("burning", "燃烧状态"),
  "ameno+geo": {
    id: "erosion",
    resolve(game, target) {
      game.changePoints(target, "磨损积分", 3);
    },
  },
};

for (const element of ["cryo", "dendro", "electro", "hydro", "pyro"]) {
  reactions[`ameno+${element}`] = spread;
  reactions[["geo", element].sort().join("+")] = petrify;
}

export function reactionRule(previous: string, incoming: string) {
  return reactions[[previous, incoming].sort().join("+")];
}

export const reactionFor = (previous: Element, incoming: Element) =>
  reactionRule(previous, incoming)?.id;
