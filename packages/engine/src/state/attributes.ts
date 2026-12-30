import type { PhaseName } from "@gec/dsl";
import { elementCodes } from "@gec/dsl/encoding";
import { phases } from "../program/dsl";
import type { directCommand } from "../program/interpreter";
import type { Resolution } from "../resolution/core";
import type { Seat } from "../types";
import { fighterAt } from "../types";
import { drawCards } from "./cards";
import { heal, restoreAP } from "./resources";
import { applyStatus, clearStatus } from "./status";
import { seatOf } from "./zones";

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
      applyStatus(game, target, command.status);
      break;
    case "clearStatuses":
      for (const status of [...fighter.statuses])
        clearStatus(game, target, status);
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
      heal(game, target, command.count);
      break;
    case "restoreAP":
      if (command.count) restoreAP(game, target, command.count);
      break;
    case "draw":
      drawCards(game, target, command.count);
      break;
    default:
      command satisfies never;
  }
}

export function setTurnDistance(
  game: Resolution,
  seat: Seat,
  skill: string | undefined,
  从: string,
  到: string,
  距离: number,
) {
  const { state } = game;
  if (!Number.isSafeInteger(距离) || 距离 < 1) throw new Error("无效的距离");
  const target = seatOf(game, 到);
  state.distances ??= {};
  state.distances[`${seatOf(game, 从)}:${target}`] = 距离;
  if (skill)
    game.log(
      {
        kind: "distanceSet",
        skill: skill,
        distance: 距离,
        character: game.characterRef(target),
      },
      [target, seat],
    );
}

export function skipPhases(
  game: Resolution,
  who: string,
  request: PhaseName | readonly PhaseName[],
) {
  const { state } = game;
  const target = seatOf(game, who);
  const requested = typeof request === "string" ? [request] : request;
  const phasesToSkip = [...new Set(requested)].filter((phase) =>
    game.permits(target, { 种类: "检查跳过阶段", 阶段: phase }),
  );
  if (!phasesToSkip.length) return;
  const current = phases[state.phase];
  const endCurrent =
    target === state.turn &&
    phasesToSkip.includes(current) &&
    (state.phase === "draw" ||
      state.phase === "play" ||
      state.phase === "discard");
  if (endCurrent) game.push({ kind: "advance" });
  state.skippedPhases ??= {};
  state.skippedPhases[target] ??= [];
  state.skippedPhases[target].push(
    ...phasesToSkip.filter((phase) => !endCurrent || phase !== current),
  );
}
