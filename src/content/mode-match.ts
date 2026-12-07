import { modeTemplates } from "../../data/modes";
import type { 模式定义, 模式开局 } from "../../data/types/modes";
import type { Resolution } from "../engine/core";
import type { CharacterRule } from "../engine/rules";
import { characters } from "./characters";
import { createTeamMatch } from "./mode-engine";

type SeatSetup = 模式开局["座位"][number];

function pairedSeats(
  definition: 模式定义,
  seats: readonly SeatSetup[],
  revealOrder: readonly number[] = [],
) {
  const roster: Record<string, CharacterRule> = { ...characters };
  const selection = definition.开始.选角[0];
  if (
    !definition.特殊玩法?.双将 ||
    !("同势力" in selection) ||
    !selection.同势力
  )
    throw new Error("双将模式需要同势力选角");
  if (
    revealOrder.length !== seats.length ||
    new Set(revealOrder).size !== seats.length ||
    revealOrder.some(
      (seat) => !Number.isInteger(seat) || seat < 0 || seat >= seats.length,
    )
  )
    throw new Error("亮将顺序必须包含每个座位");
  const factions = seats.map(({ character, deputy }, seat) => {
    const main = characters[character];
    const second = deputy ? characters[deputy] : undefined;
    const faction = main?.template?.子势力;
    if (
      character === deputy ||
      !faction ||
      main.template?.势力 !== "原神" ||
      second?.template?.势力 !== "原神" ||
      second.template.子势力 !== faction
    )
      throw new Error("主副将必须是同势力的不同原神角色");
    roster[`双将-${seat}`] = {
      ...main,
      hp: Math.floor((main.hp + second.hp) / 2),
      ap: Math.floor((main.ap + second.ap) / 2),
      skills: [...new Set([...main.skills, ...second.skills])],
    };
    return faction;
  });
  return { roster, factions };
}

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

export function createMatch(名称: string, setup: 模式开局) {
  const definition = modeTemplates.get(名称);
  if (!definition) throw new Error(`未知模式：${名称}`);
  const { 阵营, 开始, 进行, 结束 } = definition;
  const fixed = 开始.选角.flatMap((entry) =>
    "固定角色" in entry ? [entry.固定角色] : [],
  );
  const seats: readonly SeatSetup[] = [
    ...setup.座位,
    ...fixed.map((character) => ({ character, local: false })),
  ];
  const division = 阵营.划分;
  const [min, max] = 阵营.人数;
  const playerCount =
    setup.玩家人数 ?? (阵营.控制分配 ? max : setup.座位.length);
  if (!Number.isInteger(playerCount) || playerCount < min || playerCount > max)
    throw new Error("人数不符合模式规则");

  const roles =
    阵营.座位身份 ??
    ("座次" in division ? division.座次 : seats.map(({ role }) => role ?? ""));
  let teams: string[];
  let assigned = seats;
  let roster: Record<string, CharacterRule> = { ...characters };
  const wild = new Set<number>();
  if ("同势力为同阵营" in division) {
    const { roster: paired, factions } = pairedSeats(
      definition,
      seats,
      setup.亮将顺序,
    );
    roster = paired;
    teams = [...factions];
    const counts = new Map<string, number>();
    for (const seat of setup.亮将顺序 ?? []) {
      const faction = factions[seat];
      const count = (counts.get(faction) ?? 0) + 1;
      counts.set(faction, count);
      if (
        count > Math.floor(seats.length * division.超过总人数比例成为野心家)
      ) {
        wild.add(seat);
        teams[seat] = `野心家-${seat}`;
      }
    }
    assigned = seats.map((seat, index) => ({
      ...seat,
      character: `双将-${index}`,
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
  return createTeamMatch(
    definition,
    assigned,
    teams,
    {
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
        const draw = 进行?.阵亡补牌;
        const allies = game
          .seatsFrom()
          .filter(
            (position) =>
              teams[position] === teams[seat] &&
              !game.state.fighters[position].dead,
          );
        if (draw?.阵营 === teams[seat]) {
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
        const relation = teams[source] === teams[seat] ? "同阵营" : "敌对阵营";
        const killer = wild.has(source) ? "野心家" : roles[source];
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
  );
}
