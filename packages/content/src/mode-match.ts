import { modeTemplates } from "@gec/data/modes";
import { stories } from "@gec/data/stories";
import type { 模式开局 } from "@gec/dsl/types/modes";
import { teamsFor } from "@gec/engine/mode";
import type { CharacterRule, TeamRules } from "@gec/engine/rules";
import type { State } from "@gec/engine/types";
import { fighterAt, requireAt } from "@gec/engine/types";
import { characters } from "./characters";
import { createTeamMatch } from "./mode-engine";
import { pairedSeats } from "./mode-generals";
import { characterPool, deckSize } from "./mode-setup";
import { storyObjective } from "./story";

type SeatSetup = 模式开局["座位"][number];

export function createModeMatch(
  名称: string,
  setup: 模式开局,
  options: { continueAfterElimination?: boolean } = {},
) {
  const definition = modeTemplates.get(名称);
  if (!definition) throw new Error(`未知模式：${名称}`);
  const usesLevels = definition.开始.方式 === "关卡";
  const level = usesLevels
    ? stories.find((s) => s.编号 === setup.关卡)
    : undefined;
  if (
    usesLevels &&
    (!level ||
      setup.座位.length !== level.座位.length ||
      level.座位.some(
        (s, i) =>
          setup.座位[i]?.character !== s.角色 ||
          setup.座位[i]?.local !== (s.控制 === "玩家"),
      ))
  )
    throw new Error("关卡配置无效");
  const { 阵营, 开始, 进行, 结束 } = definition;
  const fixed = 开始.选角.flatMap((entry) =>
    "固定角色" in entry ? [entry.固定角色] : [],
  );
  const seats: SeatSetup[] = [
    ...setup.座位,
    ...fixed.map((character) => ({ character, local: false })),
  ];
  const division =
    "按关卡" in 阵营.划分
      ? { 座次: seats.map((s) => (s.local ? "玩家" : "人机")) }
      : 阵营.划分;
  const [min, max] = 阵营.人数;
  const defaultPlayers = () => {
    if (level) {
      return 1;
    }
    if (阵营.控制分配) {
      return max;
    }
    return setup.座位.length;
  };
  const playerCount = setup.玩家人数 ?? defaultPlayers();
  if (!Number.isInteger(playerCount) || playerCount < min || playerCount > max)
    throw new Error("人数不符合模式规则");

  const roles =
    阵营.座位身份 ??
    ("座次" in division ? division.座次 : seats.map(({ role }) => role ?? ""));
  for (const [index, seat] of seats.entries()) {
    const selection = 开始.选角.find(
      (rule) => "牌池" in rule && rule.适用 === roles[index],
    );
    if (
      selection &&
      "牌池" in selection &&
      (selection.牌池 === "机关" || selection.牌池 === "非机关角色") &&
      !characterPool(selection.牌池).includes(seat.character)
    ) {
      throw new Error(`座位角色不符合模式规则：${seat.character}`);
    }
  }
  let teams: string[];
  let assigned = seats;
  let roster: Record<string, CharacterRule> = { ...characters };
  let generals: TeamRules["generals"];
  if ("同势力为同阵营" in division) {
    const paired = pairedSeats(definition, seats, setup.亮将顺序);
    roster = paired.roster;
    teams = paired.pairs.map(({ faction }) => faction);
    generals = {
      pairs: paired.pairs,
      limit: paired.limit,
      revealOrder: paired.revealOrder,
    };
    assigned = seats.map((seat, index) => ({
      ...seat,
      character: requireAt(paired.pairs, index, "武将组合").id,
    }));
  } else if ("身份表" in division) {
    const distribution = division.身份表[seats.length];
    if (
      !distribution ||
      roles[0] !== 开始.一号位 ||
      Object.entries(distribution).some(
        ([role, count]) =>
          roles.filter((value) => value === role).length !== count,
      )
    )
      throw new Error("身份分配不符合模式规则");
    teams = roles.map(
      (role) =>
        division.同阵营.find((team) => team.includes(role))?.[0] ?? role,
    );
  } else {
    teams = [...division.座次];
  }

  const bonus = 开始.体力上限加成;
  if (bonus && seats.length >= (bonus.最少人数 ?? 0)) {
    assigned = assigned.map((seat, index) => {
      if (roles[index] !== bonus.角色) return seat;
      const character = roster[seat.character];
      if (!character) throw new Error(`未知角色：${seat.character}`);
      const id = `${seat.character}-${bonus.角色}-${index}`;
      roster[id] = { ...character, hp: character.hp + bonus.增加 };
      return { ...seat, character: id };
    });
  }
  const team: TeamRules = {
    continueAfterElimination: options.continueAfterElimination,
    teams,
    roles,
    seats,
    play: 进行,
    end: 结束,
    generals,
    story: level,
    initial: level ?? setup.初始局面,
  };
  function seatRule(seat: number) {
    const id = requireAt(assigned, seat, "分配座位").character;
    const rule = Object.hasOwn(roster, id) ? roster[id] : undefined;
    if (!rule) throw new Error(`未知角色：${id}`);
    return rule;
  }
  const counts = setup.训练手牌数;
  if (
    counts &&
    (开始.方式 !== "自由选角" ||
      counts.length !== 2 ||
      counts.some((n) => !Number.isInteger(n) || n < 0) ||
      counts[0] + counts[1] > deckSize)
  )
    throw new Error("训练初始手牌数无效");
  const match = createTeamMatch(definition, assigned, team, roster, counts);
  return {
    ...match,
    claimSeat(index: number) {
      if (seats.some((s) => s.local)) throw new Error("已有本地玩家");
      seats[index] = { ...requireAt(seats, index, "接管座位"), local: true };
    },
    ...(level
      ? {
          start: () => match.start(level.种子),
        }
      : {}),
    interaction: definition.交互,
    objectiveAt: (state: State, seat: number) =>
      level
        ? storyObjective(level, state)
        : (definition.目标.按阵营?.[
            requireAt(teamsFor(team, state), seat, "阵营")
          ] ?? definition.目标.默认),
    rolePublic: (state: State, seat: number) =>
      !("身份表" in division) ||
      (开始.初始公开身份?.includes(requireAt(roles, seat, "身份")) ?? false) ||
      (Boolean(进行?.阵亡公开身份) && fighterAt(state.fighters, seat).dead),
    teamsFor: (state: State) => teamsFor(team, state),
    seats: seats.map(({ character, deputy }, seat) => ({
      character,
      deputy,
      get local() {
        return requireAt(seats, seat, "模式座位").local;
      },
      role: requireAt(roles, seat, "身份"),
      team: requireAt(teams, seat, "阵营"),
      rule: seatRule(seat),
    })),
  };
}
