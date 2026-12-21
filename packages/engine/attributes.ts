import { elementCodes } from "@gec/dsl/encoding";
import type { Resolution } from "./core";
import { skipPhases } from "./dsl";
import type { directCommand } from "./interpreter";
import type { Seat } from "./types";
import { fighterAt } from "./types";

type Change = Exclude<
  ReturnType<typeof directCommand>,
  { kind: "damage" | "reduceDamage" }
>;
export function applyAttribute(
  game: Resolution,
  target: Seat,
  command: Change,
) {
  const fighter = fighterAt(game.state.fighters, target);
  switch (command.kind) {
    case "status":
      game.status(target, command.status);
      break;
    case "clearStatuses":
      for (const status of [...fighter.statuses])
        game.clearStatus(target, status);
      break;
    case "clearAura":
      delete fighter.aura;
      break;
    case "attach":
      game.push({
        kind: "attach",
        target,
        element: elementCodes[command.element],
      });
      break;
    case "skipPhases":
      skipPhases(game, command.target, command.phases);
      break;
    case "loseAP":
      fighter.ap = Math.max(0, fighter.ap - command.count);
      break;
    case "shield":
      fighter.sp = Math.min(8, fighter.sp + command.count);
      break;
    case "heal":
      game.heal(target, command.count);
      break;
    case "restoreAP":
      if (command.count) game.restoreAP(target, command.count);
      break;
    case "draw":
      game.draw(target, command.count);
      break;
    default:
      command satisfies never;
  }
}
