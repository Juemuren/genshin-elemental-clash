import { skillTemplates } from "../../data/templates";
import type { 初始局面, 已分配座位, 模式定义 } from "../../data/types/modes";
import { createEngine } from "../engine";
import { pass, type Resolution } from "../engine/core";
import type { CharacterRule, Mode } from "../engine/rules";
import type { Seat, State } from "../engine/types";
import { cards, createDeck } from "./cards";
import { characters } from "./characters";
import { reactionRule } from "./elements";
import { points } from "./points";
import { rescueStatus, statuses } from "./statuses";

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
      points,
      rescueStatus,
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
  initial?: 初始局面,
) {
  if (seats.length !== teams.length || !seats.some(({ local }) => local))
    throw new Error("Invalid team seats");
  const localTeams = new Set(teams.filter((_, seat) => seats[seat].local));
  if (localTeams.size !== 1) throw new Error("Local seats must share a team");
  const living = (game: Resolution) =>
    game.seatsFrom().filter((seat) => !game.state.fighters[seat].dead);
  const defaults = definition.开始.初始手牌;
  if (initial && initial.座位.length !== seats.length)
    throw new Error("初始局面座位数量无效");
  const initialHand =
    defaults === "关卡"
      ? seats.map((_, i) => {
          const hand = initial?.座位[i].手牌;
          if (!hand) throw new Error("关卡缺少初始手牌");
          return hand.length;
        })
      : seats.map(
          (_, i) =>
            initial?.座位[i].手牌?.length ??
            (typeof defaults === "number" ? defaults : defaults[i]),
        );
  const { winner: determineWinner, teamsFor = () => teams, ...hooks } = rules;
  const engine = createModeEngine(
    {
      ...hooks,
      concealResponses: definition.交互?.隐藏响应 ?? true,
      initialHand,
      initialize(game) {
        hooks.initialize?.(game);
        if (initial) prepareOpening(game, initial, initialHand);
      },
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
        if (hooks.canSurrender) return hooks.canSurrender(game, seat);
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
        const localTeam = currentTeams[seats.findIndex(({ local }) => local)];
        if (
          !active.some((seat) => seats[seat].local) &&
          !remaining.has(localTeam)
        )
          return "defeat";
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

export function reserveOpeningCard(game: Resolution, kind: string) {
  const { deck } = game.state;
  const index = deck.findIndex((card) => card.kind === kind);
  if (index < 0) throw new Error(`初始局面缺少卡牌：${kind}`);
  return deck.splice(index, 1)[0];
}

// 从洗好的牌堆预留指定牌，再按正常发牌顺序放回，保留原有牌实例和摸牌事件。
function prepareOpening(
  game: Resolution,
  initial: 初始局面,
  counts: readonly number[],
) {
  const { deck, fighters } = game.state;
  const reserve = (kind: string) => reserveOpeningCard(game, kind);
  const hands = initial.座位.map(({ 体力, 手牌 }, seat) => {
    if (体力 !== undefined) {
      if (!Number.isInteger(体力) || 体力 < 1 || 体力 > game.limit(seat, "HP"))
        throw new Error("初始体力无效");
      fighters[seat].hp = 体力;
    }
    return 手牌?.map(reserve);
  });
  const top = initial.牌堆顶?.map(reserve) ?? [];
  const cards = game.seatsFrom().flatMap((seat) => {
    if (hands[seat]) return hands[seat];
    if (deck.length < counts[seat]) throw new Error("初始手牌不足");
    return deck.splice(0, counts[seat]);
  });
  deck.unshift(...cards, ...top);
}
