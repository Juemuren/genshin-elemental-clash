import type { GameQuery } from "./core";
import { pass, type Resolution } from "./core";
import { chooseGeneral, generalOffers } from "./generals";
import type { TeamRules } from "./rules";
import type { Offer, Result, Seat, State } from "./types";
import { fighterAt, requireAt } from "./types";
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

const living = (game: GameQuery) =>
  game.seatsFrom().filter((seat) => !fighterAt(game.state.fighters, seat).dead);
export function nextTurn(game: Resolution) {
  const team = game.rules.mode.team;
  const rule = team?.play?.轮替;
  if (!team || !rule) return;
  const { teams } = team;
  const { fighters, turn, round, lastTurn } = game.state;
  if (round < rule.起始轮) return;
  const [first, second] = rule.交替阵营;
  const firstSeat = teams.findIndex(
    (team, seat) => team === first && !fighterAt(fighters, seat).dead,
  );
  if (firstSeat < 0) return;
  const previous = turn === firstSeat ? (lastTurn ?? firstSeat) : turn;
  const next = game
    .seatsFrom(previous + 1)
    .find((seat) => teams[seat] === second && !fighterAt(fighters, seat).dead);
  if (next === undefined) return;
  return turn === firstSeat
    ? { turn: next, round }
    : { turn: firstSeat, round: round + Number(next <= turn) };
}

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
export function onDeath(game: Resolution, seat: Seat, source?: Seat) {
  const team = game.rules.mode.team;
  if (!team) return;
  const { roles, teams, play: 进行 } = team;
  const activeTeams = teamsFor(team, game.state);
  const victimTeam = requireAt(activeTeams, seat, "阵营");
  const draw = 进行?.阵亡补牌;
  const allies = game
    .seatsFrom()
    .filter(
      (position) =>
        activeTeams[position] === victimTeam &&
        !fighterAt(game.state.fighters, position).dead,
    );
  if (draw && draw.阵营 === victimTeam) {
    const dead =
      teams.filter((team) => team === draw.阵营).length - allies.length;
    const count = draw.按阵亡次序[dead - 1];
    if (count) for (const ally of allies) game.draw(ally, count);
  }
  if (
    source === undefined ||
    source === seat ||
    fighterAt(game.state.fighters, source).dead
  )
    return;
  const sourceTeam = requireAt(activeTeams, source, "阵营");
  const relation = sourceTeam === victimTeam ? "同阵营" : "敌对阵营";
  if (sourceTeam.startsWith("暗置-")) return;
  const killer = sourceTeam.startsWith("野心家-") ? "野心家" : roles[source];
  if (victimTeam.startsWith("暗置-") && killer !== "野心家") return;
  const effect = 进行?.击杀奖惩?.find(
    (rule) =>
      (rule.击杀者 === undefined || rule.击杀者 === killer) &&
      (rule.阵亡者 === undefined || rule.阵亡者 === roles[seat]) &&
      (rule.阵营关系 === undefined || rule.阵营关系 === relation),
  )?.结果;
  if (effect === "弃置手牌和装备") game.discardHandAndEquipment(source);
  else if (effect)
    game.draw(
      source,
      effect.摸牌 === "阵亡前的阵营人数" ? allies.length + 1 : effect.摸牌,
    );
}
export function modeOffers(game: GameQuery, seat: Seat): Offer[] {
  const team = game.rules.mode.team;
  if (!team) return [];
  const offers = generalOffers(game, seat);
  const active = living(game);
  const currentTeams = teamsFor(team, game.state);
  if (
    team.end.可议和 &&
    game.state.round >= team.end.投降起始轮 &&
    active.length === 2 &&
    currentTeams[requireAt(active, 0, "存活座位")] !==
      currentTeams[requireAt(active, 1, "存活座位")]
  ) {
    offers.push({
      key: "offerTruce",
      label: { kind: "modeOption", option: "发起议和" },
      action: { kind: "mode", option: "offerTruce" },
    });
  }
  return offers;
}
export function chooseMode(game: Resolution, seat: Seat, option: string) {
  if (option === "offerTruce") {
    const opponent = living(game).find((position) => position !== seat);
    if (opponent === undefined) return;
    game.waitFor({
      seat: opponent,
      title: { kind: "modePrompt", prompt: "是否同意议和？" },
      handler: { kind: "modeChoice" },
      options: [
        {
          id: "acceptTruce",
          label: { kind: "modeOption", option: "同意议和" },
        },
        { ...pass, label: { kind: "modeOption", option: "拒绝议和" } },
      ],
    });
  } else if (option === "acceptTruce") {
    game.finish("draw", { kind: "truce" });
  } else {
    chooseGeneral(game, seat, option);
  }
}
export function canSurrender(game: GameQuery, seat: Seat) {
  const team = game.rules.mode.team;
  if (!team) return true;
  if (team.story)
    return requireAt(team.story.座位, seat, "关卡座位").控制 === "玩家";
  const currentTeams = teamsFor(team, game.state);
  const active = living(game).map((position) => currentTeams[position]);
  return (
    new Set(active).size === 2 &&
    active.filter((team) => team === currentTeams[seat]).length === 1
  );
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
    return currentTeams.some(
      (team, seat) =>
        team === winner && requireAt(seats, seat, "模式座位").local,
    )
      ? "victory"
      : "defeat";
  }
  if (team.continueAfterElimination) return;
  const localTeam = currentTeams[seats.findIndex(({ local }) => local)];
  if (
    !active.some((seat) => requireAt(seats, seat, "模式座位").local) &&
    !remaining.has(localTeam)
  )
    return "defeat";
}
export function recordReaction(
  game: Resolution,
  source: Seat | undefined,
  target: Seat,
  name: string,
) {
  const { state } = game;
  const level = game.rules.mode.team?.story;
  if (!level) return;
  if (
    source === undefined ||
    requireAt(level.座位, source, "关卡座位").控制 !== "玩家" ||
    requireAt(level.座位, target, "关卡座位").控制 === "玩家" ||
    !state.reactions
  )
    return;
  state.reactions[name] = (state.reactions[name] ?? 0) + 1;
}
export function objectiveMet(game: Resolution) {
  const { state } = game;
  const level = game.rules.mode.team?.story;
  if (!level) return true;
  return level.通关条件.every(
    (c) => c.类型 === "击败敌方" || (state.reactions?.[c.反应] ?? 0) >= c.次数,
  );
}
