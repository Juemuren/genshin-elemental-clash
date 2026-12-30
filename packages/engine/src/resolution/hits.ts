import type { Hit, Judgment } from "../types";
import type { Resolution } from "./core";

export function queueAttack(game: Resolution, hit: Hit) {
  game.push({ kind: "attack", hit });
}

export function queueDamage(game: Resolution, hit: Hit) {
  game.push({ kind: "hit", hit });
}

export function continueDefense(game: Resolution, hit: Hit) {
  game.push({ kind: "defend", hit });
}

export function queueJudgment(
  game: Resolution,
  remaining: number,
  judgment: Judgment,
) {
  game.push({ kind: "judge", remaining, judgment });
}
