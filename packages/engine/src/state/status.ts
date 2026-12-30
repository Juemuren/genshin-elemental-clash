import type { Resolution } from "../resolution/core";
import { queueSkillTriggers } from "../resolution/triggers";
import type { Seat } from "../types";
import { fighterAt } from "../types";
import { characterId as instanceId } from "./zones";

export function clearStatus(game: Resolution, seat: Seat, status: string) {
  const fighter = fighterAt(game.state.fighters, seat);
  if (!fighter.statuses.includes(status)) return false;
  fighter.statuses = fighter.statuses.filter((value) => value !== status);
  game.log(
    {
      kind: "statusCleared",
      character: game.characterRef(seat),
      status,
    },
    [seat],
  );
  return true;
}

export function applyStatus(game: Resolution, seat: Seat, status: string) {
  if (
    !Object.hasOwn(game.rules.statuses, status) ||
    status === game.rules.rescueStatus
  )
    throw new Error(`不能直接进入状态：${status}`);
  const fighter = fighterAt(game.state.fighters, seat);
  if (fighter.statuses.includes(status)) return;
  fighter.statuses.push(status);
  game.log(
    {
      kind: "statusApplied",
      character: game.characterRef(seat),
      status,
    },
    [seat],
  );
  queueSkillTriggers(
    game,
    {
      种类: "进入状态",
      角色: instanceId(game, seat),
      状态: status,
    },
    [seat],
  );
}
