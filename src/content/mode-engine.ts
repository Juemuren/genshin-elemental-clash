import { skillTemplates } from "../../data/templates";
import type { 已分配座位, 模式定义 } from "../../data/types/modes";
import { createEngine } from "../engine";
import type { Resolution } from "../engine/core";
import type { CharacterRule, Mode } from "../engine/rules";
import type { Seat } from "../engine/types";
import { cards, createDeck } from "./cards";
import { characters } from "./characters";
import { reactionRule } from "./elements";
import { resolveEndPhaseCounters, statuses } from "./statuses";

export function createModeEngine(
  mode: Mode,
  roster: Readonly<Record<string, CharacterRule>> = characters,
) {
  return createEngine(
    {
      cards,
      characters: roster,
      statuses,
      skills: {},
      effects: {},
      reaction: reactionRule,
      makeDeck: createDeck,
      onEndPhase: resolveEndPhaseCounters,
      mode,
    },
    skillTemplates.values(),
  );
}

export function createTeamMatch(
  definition: 模式定义,
  seats: readonly 已分配座位[],
  teams: readonly string[],
  rules: Pick<Mode, "onDeath" | "nextTurn"> & {
    winner?: (game: Resolution, defeated: Seat) => string | undefined;
  } = {},
  roster?: Readonly<Record<string, CharacterRule>>,
) {
  if (seats.length !== teams.length || !seats.some(({ local }) => local))
    throw new Error("Invalid team seats");
  const localTeams = new Set(teams.filter((_, seat) => seats[seat].local));
  if (localTeams.size !== 1) throw new Error("Local seats must share a team");
  const living = (game: Resolution) =>
    game.seatsFrom().filter((seat) => !game.state.fighters[seat].dead);
  const initialHand = definition.开始.初始手牌;
  const { winner: determineWinner, ...hooks } = rules;
  const engine = createModeEngine(
    {
      ...hooks,
      automatic: seats.map(({ local }) => !local),
      initialHand:
        typeof initialHand === "number"
          ? seats.map(() => initialHand)
          : initialHand,
      surrenderRound: definition.结束.投降起始轮,
      canSurrender(game, seat) {
        const active = living(game).map((position) => teams[position]);
        return (
          new Set(active).size === 2 &&
          active.filter((team) => team === teams[seat]).length === 1
        );
      },
      outcome(game, defeated) {
        const active = living(game);
        const remaining = new Set(active.map((seat) => teams[seat]));
        const winner =
          determineWinner?.(game, defeated) ??
          (remaining.size === 1 ? remaining.values().next().value : undefined);
        if (winner !== undefined)
          return localTeams.has(winner) ? "victory" : "defeat";
        if (!active.some((seat) => seats[seat].local)) return "defeat";
      },
    },
    roster,
  );
  const picks = seats.map(({ character }) => character);
  return {
    ...engine,
    start: (seed: number) => engine.start(picks, seed),
    startAsync: (seed: number) => engine.startAsync(picks, seed),
  };
}
