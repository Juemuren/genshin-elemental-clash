import { skillTemplates } from "../../data/templates";
import type { 已分配座位, 模式定义 } from "../../data/types/modes";
import { createEngine } from "../engine";
import { pass, type Resolution } from "../engine/core";
import type { CharacterRule, Mode } from "../engine/rules";
import type { Seat, State } from "../engine/types";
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
  rules: Partial<Mode> & {
    teamsFor?: (state: State) => readonly string[];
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
  const { winner: determineWinner, teamsFor = () => teams, ...hooks } = rules;
  // 无为人机只会跳过决策。最后一个本地角色阵亡后，按座次接管存活队友。
  function substitute(state: State) {
    if (seats.some(({ local }, i) => local && !state.fighters[i].dead)) return;
    const current = teamsFor(state);
    const team = current[seats.findIndex(({ local }) => local)];
    const seat = current.findIndex(
      (id, i) => id === team && !state.fighters[i].dead,
    );
    return seat < 0 ? undefined : seat;
  }
  const engine = createModeEngine(
    {
      ...hooks,
      substitute,
      automatic: seats.map(({ local }) => !local),
      initialHand:
        typeof initialHand === "number"
          ? seats.map(() => initialHand)
          : initialHand,
      surrenderRound: definition.结束.投降起始轮,
      offers(game, seat) {
        const offers = hooks.offers?.(game, seat) ?? [];
        const active = living(game);
        const currentTeams = teamsFor(game.state);
        if (
          definition.结束.可议和 &&
          game.state.round >= definition.结束.投降起始轮 &&
          active.length === 2 &&
          currentTeams[active[0]] !== currentTeams[active[1]]
        ) {
          offers.push({
            key: "offerTruce",
            label: { kind: "modeOption", option: "发起议和" },
            action: { kind: "mode", option: "offerTruce" },
          });
        }
        return offers;
      },
      choose(game, seat, option) {
        if (option === "offerTruce") {
          const opponent = living(game).find((position) => position !== seat);
          if (opponent === undefined) return;
          game.state.decision = {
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
          };
        } else if (option === "acceptTruce") {
          game.finish("draw", { kind: "truce" });
        } else {
          hooks.choose?.(game, seat, option);
        }
      },
      canSurrender(game, seat) {
        const currentTeams = teamsFor(game.state);
        const active = living(game).map((position) => currentTeams[position]);
        return (
          new Set(active).size === 2 &&
          active.filter((team) => team === currentTeams[seat]).length === 1
        );
      },
      outcome(game, defeated) {
        const active = living(game);
        const currentTeams = teamsFor(game.state);
        const remaining = new Set(active.map((seat) => currentTeams[seat]));
        const winner =
          determineWinner?.(game, defeated) ??
          (remaining.size === 1 ? remaining.values().next().value : undefined);
        if (winner !== undefined)
          return currentTeams.some(
            (team, seat) => team === winner && seats[seat].local,
          )
            ? "victory"
            : "defeat";
        if (
          !active.some((seat) => seats[seat].local) &&
          substitute(game.state) === undefined
        )
          return "defeat";
      },
    },
    roster,
  );
  const picks = seats.map(({ character }) => character);
  return {
    ...engine,
    isLocal: (state: State, seat: Seat) =>
      seats[seat].local || substitute(state) === seat,
    start: (seed: number) => engine.start(picks, seed),
    startAsync: (seed: number) => engine.startAsync(picks, seed),
  };
}
