import { modeTemplates } from "../../data/modes";
import { stories } from "../../data/stories";
import type { 模式定义, 模式开局 } from "../../data/types/modes";
import type { Resolution } from "../engine/core";
import type { CharacterRule, Mode } from "../engine/rules";
import type { State } from "../engine/types";
import { characters } from "./characters";
import { createTeamMatch } from "./mode-engine";
import { pairedSeats } from "./mode-generals";
import { characterPool } from "./mode-setup";
import { storyObjective, storyRules } from "./story";

type SeatSetup = 模式开局["座位"][number];

function alternate(
  game: Resolution,
  teams: readonly string[],
  rule: NonNullable<NonNullable<模式定义["进行"]>["轮替"]>,
) {
  const { fighters, turn, round, lastTurn } = game.state;
  if (round < rule.起始轮) return;
  const [first, second] = rule.交替阵营;
  const firstSeat = teams.findIndex(
    (team, seat) => team === first && !fighters[seat].dead,
  );
  if (firstSeat < 0) return;
  const previous = turn === firstSeat ? (lastTurn ?? firstSeat) : turn;
  const next = game
    .seatsFrom(previous + 1)
    .find((seat) => teams[seat] === second && !fighters[seat].dead);
  if (next === undefined) return;
  return turn === firstSeat
    ? { turn: next, round }
    : { turn: firstSeat, round: round + Number(next <= turn) };
}

export function createModeMatch(名称: string, setup: 模式开局) {
  const definition = modeTemplates.get(名称);
  if (!definition) throw new Error(`未知模式：${名称}`);
  const level =
    名称 === "故事模式"
      ? stories.find((s) => s.编号 === setup.关卡)
      : undefined;
  if (
    名称 === "故事模式" &&
    (!level ||
      setup.座位.length !== level.座位.length ||
      level.座位.some(
        (s, i) =>
          setup.座位[i].character !== s.角色 ||
          setup.座位[i].local !== (s.控制 === "玩家"),
      ))
  )
    throw new Error("关卡配置无效");
  const { 阵营, 开始, 进行, 结束 } = definition;
  const fixed = 开始.选角.flatMap((entry) =>
    "固定角色" in entry ? [entry.固定角色] : [],
  );
  const seats: readonly SeatSetup[] = [
    ...setup.座位,
    ...fixed.map((character) => ({ character, local: false })),
  ];
  const division =
    "按关卡" in 阵营.划分
      ? { 座次: seats.map((s) => (s.local ? "玩家" : "人机")) }
      : 阵营.划分;
  const [min, max] = 阵营.人数;
  const playerCount =
    setup.玩家人数 ?? (level ? 1 : 阵营.控制分配 ? max : setup.座位.length);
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
  let factionHooks: Partial<Mode> = {};
  let teamsFor: ((state: State) => readonly string[]) | undefined;
  if ("同势力为同阵营" in division) {
    const paired = pairedSeats(definition, seats, setup.亮将顺序);
    roster = paired.roster;
    teams = paired.pairs.map(({ faction }) => faction);
    teamsFor = paired.teamsFor;
    factionHooks = paired.hooks;
    assigned = seats.map((seat, index) => ({
      ...seat,
      character: paired.pairs[index].id,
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
  const rotation = 进行?.轮替;
  const match = createTeamMatch(
    definition,
    assigned,
    teams,
    {
      ...factionHooks,
      ...(level ? storyRules(level) : {}),
      teamsFor,
      displayName:
        factionHooks.displayName ?? ((_game, seat) => seats[seat].character),
      nextTurn: rotation
        ? (game) => alternate(game, teams, rotation)
        : undefined,
      winner(game, defeated) {
        const rule = 结束.关键角色落败;
        if (!rule || roles[defeated] !== rule.角色) return;
        const opponents = game.state.fighters.filter(
          ({ dead }, seat) => seat !== defeated && !dead,
        );
        const opponent = roles.indexOf(rule.单挑对手);
        return opponents.length === 1 &&
          opponent >= 0 &&
          !game.state.fighters[opponent].dead
          ? teams[opponent]
          : rule.其余情况胜方;
      },
      onDeath(game, seat, source) {
        const activeTeams = teamsFor?.(game.state) ?? teams;
        const draw = 进行?.阵亡补牌;
        const allies = game
          .seatsFrom()
          .filter(
            (position) =>
              activeTeams[position] === activeTeams[seat] &&
              !game.state.fighters[position].dead,
          );
        if (draw?.阵营 === activeTeams[seat]) {
          const dead =
            teams.filter((team) => team === draw.阵营).length - allies.length;
          const count = draw.按阵亡次序[dead - 1];
          if (count) for (const ally of allies) game.draw(ally, count);
        }
        if (
          source === undefined ||
          source === seat ||
          game.state.fighters[source].dead
        )
          return;
        const relation =
          activeTeams[source] === activeTeams[seat] ? "同阵营" : "敌对阵营";
        if (activeTeams[source].startsWith("暗置-")) return;
        const killer = activeTeams[source].startsWith("野心家-")
          ? "野心家"
          : roles[source];
        if (activeTeams[seat].startsWith("暗置-") && killer !== "野心家")
          return;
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
            effect.摸牌 === "阵亡前的阵营人数"
              ? allies.length + 1
              : effect.摸牌,
          );
      },
    },
    roster,
    level ?? setup.初始局面,
  );
  return {
    ...match,
    ...(level
      ? {
          start: () => match.start(level.种子),
          startAsync: () => match.startAsync(level.种子),
        }
      : {}),
    interaction: definition.交互,
    objectiveAt: (state: State, seat: number) =>
      level
        ? storyObjective(level, state)
        : (definition.目标.按阵营?.[(teamsFor?.(state) ?? teams)[seat]] ??
          definition.目标.默认),
    rolePublic: (state: State, seat: number) =>
      !("身份表" in division) ||
      (开始.初始公开身份?.includes(roles[seat]) ?? false) ||
      (Boolean(进行?.阵亡公开身份) && state.fighters[seat].dead),
    teamsFor: (state: State) => teamsFor?.(state) ?? teams,
    seats: seats.map(({ character, deputy, local }, seat) => ({
      character,
      deputy,
      local,
      role: roles[seat],
      team: teams[seat],
      rule: roster[assigned[seat].character],
    })),
  };
}
