import type { Resolution } from "../resolution/core";
import { onDeath, outcome } from "../rules/mode";
import { discardCards } from "../state/cards";
import type { Seat } from "../types";
import { fighterAt } from "../types";

export function resolveDeath(game: Resolution, seat: Seat, source?: Seat) {
  const fighter = fighterAt(game.state.fighters, seat);
  if (fighter.dead) return;
  fighter.dead = true;
  discardCards(game, seat, fighter.hand.splice(0));
  for (const cards of Object.values(fighter.piles))
    discardCards(game, seat, cards.splice(0));
  game.log(
    { kind: "died", character: game.characterRef(seat) },
    source === undefined ? [seat] : [seat, source],
  );
  const mode = game.rules.mode;
  const result = outcome(game, seat) ?? mode.defeat?.[seat];
  if (result) {
    game.finish(
      result,
      { kind: "died", character: game.characterRef(seat) },
      seat,
    );
  } else {
    onDeath(game, seat, source);
  }
}
