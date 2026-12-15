import type { statusTemplates } from "../../data/templates/statuses";
import { dying } from "../engine/combat";
import type { Resolution } from "../engine/core";
import type { StatusRule } from "../engine/rules";
import type { Seat } from "../engine/types";
import { elementalDamage } from "./elements";

export const statuses = {
  freeze: {
    block: ["cards", "skills"],
    clearOnElement: ["pyro", "electro", "geo"],
    clearOnDamage: 2,
    afterTurn(game, seat) {
      game.clearStatus(seat, "freeze");
      elementalDamage(game, seat, 1, "cryo");
    },
  },
  dormant: {
    clearOnElement: "any",
    clearOnDamage: 1,
    beforeTurn(game, seat) {
      game.clearStatus(seat, "dormant");
      return "skip";
    },
  },
  quicken: { block: ["defense"], boostDamage: 1, clearOnDamage: 1 },
  burning: {
    clearOnElement: ["cryo", "hydro", "geo"],
    clearOnDying: true,
    afterUse(game, seat) {
      if (game.state.turn !== seat) elementalDamage(game, seat, 1, "pyro");
    },
  },
  petrify: {
    block: ["cards", "skills", "damage", "attachment"],
    beforeTurn(game, seat) {
      const count = game.state.fighters.filter((fighter) =>
        fighter.statuses.includes("petrify"),
      ).length;
      game.clearStatus(seat, "petrify");
      game.state.stack.push({ kind: "advance" });
      elementalDamage(game, seat, count, "geo");
      return "resume";
    },
  },
} satisfies Partial<Record<keyof typeof statusTemplates, StatusRule>>;

export function resolveEndPhaseCounters(game: Resolution, seat: Seat) {
  const fighter = game.state.fighters[seat];
  if (!fighter.counters.erosion) return;
  game.erosion(seat, -1);
  fighter.hp--;
  game.log(
    { kind: "eroded", point: "erosion", character: game.characterId(seat) },
    [seat],
  );
  dying(game, seat);
}
