import { skillTemplates } from "@gec/data/templates";
import type { 已分配座位, 模式定义 } from "@gec/dsl/types/modes";
import { createEngine } from "@gec/engine";
import type { CharacterRule, Mode, Rulebook } from "@gec/engine/rules";
import { requireAt } from "@gec/engine/types";
import { cards, createDeck } from "./cards";
import { characters } from "./characters";
import { reactions } from "./elements";
import { points } from "./points";
import { rescueStatus, statuses } from "./statuses";

export function createModeRulebook(
  mode: Mode,
  roster: Readonly<Record<string, CharacterRule>> = characters,
): Rulebook {
  return {
    cards,
    characters: roster,
    statuses,
    skills: {},

    reactions,
    deck: createDeck(),
    points,
    rescueStatus,
    mode,
  };
}

export function createModeEngine(
  mode: Mode,
  roster: Readonly<Record<string, CharacterRule>> = characters,
) {
  return createEngine(
    createModeRulebook(mode, roster),
    skillTemplates.values(),
  );
}

export function createTeamMatch(
  definition: 模式定义,
  seats: readonly 已分配座位[],
  team: import("@gec/engine/rules").TeamRules,
  roster?: Readonly<Record<string, CharacterRule>>,
  handCounts?: readonly [number, number],
) {
  const { teams, initial } = team;
  if (seats.length !== teams.length || !seats.length)
    throw new Error("Invalid team seats");
  const localTeams = new Set(
    teams.filter((_, seat) => requireAt(seats, seat, "模式座位").local),
  );
  if (localTeams.size > 1) throw new Error("Local seats must share a team");
  const defaults = handCounts ?? definition.开始.初始手牌;
  if (initial && initial.座位.length !== seats.length)
    throw new Error("初始局面座位数量无效");
  const initialHand =
    defaults === "关卡"
      ? seats.map((_, i) => {
          const hand = initial?.座位[i]?.手牌;
          if (!hand) throw new Error("关卡缺少初始手牌");
          return hand.length;
        })
      : seats.map(
          (_, i) =>
            initial?.座位[i]?.手牌?.length ??
            (typeof defaults === "number"
              ? defaults
              : requireAt(defaults, i, "初始手牌数量")),
        );
  const engine = createModeEngine(
    {
      team,
      roundLimit: team.story?.轮数上限,
      concealResponses: definition.交互?.隐藏响应 ?? true,
      initialHand,
      surrenderRound: definition.结束.投降起始轮,
    },
    roster,
  );
  const picks = seats.map(({ character }) => character);
  return {
    ...engine,
    start: (seed: number) => engine.start(picks, seed),
  };
}
