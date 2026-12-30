import type { GameQuery, Resolution } from "../resolution/core";
import type { TeamRules } from "../rules/rules";
import type { Result, Seat, State } from "../types";
import { fighterAt, requireAt } from "../types";
export function teamsFor(team: TeamRules, state: Pick<State, "revealedSeats">) {
  if (!team.generals) return team.teams;
  const { pairs, limit } = team.generals;
  const teams = pairs.map((_, index) => `暗置-${index}`);
  const counts = new Map<string, number>();
  for (const seat of state.revealedSeats ?? []) {
    const { faction } = requireAt(pairs, seat, "武将组合");
    const count = (counts.get(faction) ?? 0) + 1;
    counts.set(faction, count);
    teams[seat] = count > limit ? `野心家-${seat}` : faction;
  }
  return teams;
}

export const living = (game: GameQuery) =>
  game.seatsFrom().filter((seat) => !fighterAt(game.state.fighters, seat).dead);
function keyWinner(game: Resolution, team: TeamRules, defeated: Seat) {
  const { roles, teams, end: 结束 } = team;
  const rule = 结束.关键角色落败;
  if (!rule || roles[defeated] !== rule.角色) return;
  const opponents = game.state.fighters.filter(
    ({ dead }, seat) => seat !== defeated && !dead,
  );
  const opponent = roles.indexOf(rule.单挑对手);
  return opponents.length === 1 &&
    opponent >= 0 &&
    !fighterAt(game.state.fighters, opponent).dead
    ? teams[opponent]
    : rule.其余情况胜方;
}
export function outcome(game: Resolution, defeated?: Seat): Result | undefined {
  const team = game.rules.mode.team;
  if (!team) return;
  const { seats } = team;
  const active = living(game).filter((seat) => seat !== defeated);
  const currentTeams = teamsFor(team, game.state);
  const remaining = new Set(active.map((seat) => currentTeams[seat]));
  const winner =
    (defeated === undefined ? undefined : keyWinner(game, team, defeated)) ??
    (remaining.size === 1 ? remaining.values().next().value : undefined);
  if (winner !== undefined) {
    game.state.winningTeam = winner;
    if (!seats.some((s) => s.local)) return "completed";
    return currentTeams.some(
      (team, seat) =>
        team === winner && requireAt(seats, seat, "模式座位").local,
    )
      ? "victory"
      : "defeat";
  }
  if (team.continueAfterElimination || !seats.some((s) => s.local)) return;
  const localTeam = currentTeams[seats.findIndex(({ local }) => local)];
  if (
    !active.some((seat) => requireAt(seats, seat, "模式座位").local) &&
    !remaining.has(localTeam)
  )
    return "defeat";
}
