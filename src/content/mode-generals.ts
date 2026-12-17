import type { 模式定义, 模式开局 } from "../../data/types/modes";
import { pass, type Resolution, withPass } from "../engine/core";
import type { CharacterRule, Mode } from "../engine/rules";
import { isLocked } from "../engine/rules";
import type { Offer, State } from "../engine/types";
import { characters } from "./characters";

type SeatSetup = 模式开局["座位"][number];

export function pairedSeats(
  definition: 模式定义,
  seats: readonly SeatSetup[],
  revealOrder?: readonly number[],
) {
  const rule = definition.特殊玩法?.双将;
  const selection = definition.开始.选角[0];
  if (!rule || !("同势力" in selection) || !selection.同势力)
    throw new Error("双将模式需要同势力选角");
  if (
    revealOrder &&
    (revealOrder.length !== seats.length ||
      new Set(revealOrder).size !== seats.length ||
      revealOrder.some(
        (seat) => !Number.isInteger(seat) || seat < 0 || seat >= seats.length,
      ))
  )
    throw new Error("亮将顺序必须包含每个座位");

  const roster: Record<string, CharacterRule> = { ...characters };
  const pairs = seats.map(({ character, deputy }, seat) => {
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
    const id = `双将-${seat}`;
    const hp = main.hp + second.hp;
    const ap = main.ap + second.ap;
    roster[id] = {
      ...main,
      hp: Math.floor(hp / 2),
      ap: Math.floor(ap / 2),
      skills: [...new Set([...main.skills, ...second.skills])],
    };
    return {
      id,
      faction,
      main,
      second,
      bonus: {
        [rule.亮出双将后半点积分.体力]: hp % 2,
        [rule.亮出双将后半点积分.行动]: ap % 2,
      },
    };
  });

  const division = definition.阵营.划分;
  if (!("同势力为同阵营" in division)) throw new Error("双将模式需要势力规则");
  const limit = Math.floor(seats.length * division.超过总人数比例成为野心家);
  function teamsFor(state: State): string[] {
    const teams = seats.map((_, index) => `暗置-${index}`);
    const counts = new Map<string, number>();
    for (const seat of state.revealedSeats ?? []) {
      const { faction } = pairs[seat];
      const count = (counts.get(faction) ?? 0) + 1;
      counts.set(faction, count);
      teams[seat] = count > limit ? `野心家-${seat}` : faction;
    }
    return teams;
  }

  function reveal(game: Resolution, seat: number, mask: number) {
    const generals = game.state.generals?.[seat];
    if (!generals || (generals.shown & mask) === mask) return;
    const previouslyShown = generals.shown;
    const wasHidden = previouslyShown === 0;
    const pair = pairs[seat];
    generals.shown |= mask;
    game.state.fighters[seat].element =
      generals.shown & 1 ? pair.main.element : pair.second.element;
    if (wasHidden) {
      game.state.revealedSeats ??= [];
      game.state.revealedSeats.push(seat);
    }
    game.log({ kind: "revealed", character: game.characterId(seat) }, [seat]);
    const skills = (shown: number) =>
      new Set([
        ...(shown & 1 ? pair.main.skills : []),
        ...(shown & 2 ? pair.second.skills : []),
      ]);
    const before = skills(previouslyShown);
    for (const skill of skills(generals.shown)) {
      const point = game.rules.skills[skill].pointCost;
      if (point && !before.has(skill)) game.changePoints(seat, point, 1);
    }
    if (generals.shown === 3)
      for (const [name, count] of Object.entries(pair.bonus))
        game.changePoints(seat, name, count);
    if (wasHidden && game.state.revealedSeats?.length === 1)
      game.draw(seat, definition.进行?.首次亮将摸牌 ?? 0);
    if (wasHidden && !game.state.result) {
      const result = game.rules.mode.outcome?.(game, seat);
      if (result)
        game.finish(
          result,
          {
            kind: "revealed",
            character: game.characterId(seat),
          },
          seat,
        );
    }
  }

  const labels: Record<string, string> = {
    main: "亮出主将",
    deputy: "亮出副将",
    both: "亮出双将",
  };
  const option = (id: string) => ({
    id,
    label: { kind: "modeOption" as const, option: labels[id] },
  });
  function revealOptions(state: State, seat: number) {
    const shown = state.generals?.[seat].shown ?? 0;
    return [
      ...((shown & 1) === 0 ? ["main"] : []),
      ...((shown & 2) === 0 ? ["deputy"] : []),
      ...(shown === 0 ? ["both"] : []),
    ];
  }
  function isRevealed(state: State, seat: number, skill: string) {
    const shown = state.generals?.[seat].shown ?? 0;
    return Boolean(
      (shown & 1 && pairs[seat].main.skills.includes(skill)) ||
        (shown & 2 && pairs[seat].second.skills.includes(skill)),
    );
  }

  const hooks = {
    initialize(game) {
      game.state.generals = pairs.map((pair, seat) => {
        const shown = revealOrder?.includes(seat) ? 3 : 0;
        const { points } = game.state.fighters[seat];
        if (shown) Object.assign(points, pair.bonus);
        else
          for (const [name, rule] of Object.entries(game.rules.points))
            if (rule.技能类型) points[name] = 0;
        return { shown };
      });
      game.state.revealedSeats = [...(revealOrder ?? [])];
    },
    displayName(game, seat) {
      const shown = game.state.generals?.[seat].shown ?? 0;
      return (
        [
          shown & 1 ? seats[seat].character : undefined,
          shown & 2 ? seats[seat].deputy : undefined,
        ]
          .filter(Boolean)
          .join(" / ") || `暗将 · ${seat + 1}号位`
      );
    },
    prepare(game, seat) {
      if (game.state.revealTurn === game.turnNumber) return false;
      const choices = revealOptions(game.state, seat);
      if (!choices.length) return false;
      game.state.revealTurn = game.turnNumber;
      game.state.decision = {
        seat,
        title: { kind: "modePrompt", prompt: "选择是否亮将" },
        handler: { kind: "modeChoice" },
        options: withPass(choices.map(option), {
          ...pass,
          label: { kind: "modeOption", option: "不亮将" },
        }),
      };
      return true;
    },
    offers(game, seat) {
      if (game.state.phase !== "play") return [];
      const eligible = (skills: readonly string[]) =>
        skills.some((skill) => isLocked(game.rules.skills[skill]));
      const mainLock = eligible(pairs[seat].main.skills);
      const deputyLock = eligible(pairs[seat].second.skills);
      const choices = revealOptions(game.state, seat).filter((id) =>
        id === "main"
          ? mainLock
          : id === "deputy"
            ? deputyLock
            : mainLock && deputyLock,
      );
      return choices.map(
        (id): Offer => ({
          key: id,
          label: option(id).label,
          action: { kind: "mode", option: id },
        }),
      );
    },
    choose(game, seat, id) {
      if (id === "main" || id === "deputy" || id === "both")
        reveal(game, seat, id === "main" ? 1 : id === "deputy" ? 2 : 3);
    },
    grantsPointOnReveal(game, seat, skill) {
      return (
        (pairs[seat].main.skills.includes(skill) ||
          pairs[seat].second.skills.includes(skill)) &&
        !isRevealed(game.state, seat, skill)
      );
    },
    revealSkill(game, seat, skill) {
      const isMain = pairs[seat].main.skills.includes(skill);
      const isDeputy = pairs[seat].second.skills.includes(skill);
      if ((isMain || isDeputy) && !isRevealed(game.state, seat, skill))
        reveal(game, seat, isMain ? 1 : 2);
    },
    mandatorySkill(game, seat, skill) {
      return (
        (!pairs[seat].main.skills.includes(skill) &&
          !pairs[seat].second.skills.includes(skill)) ||
        isRevealed(game.state, seat, skill)
      );
    },
  } satisfies Partial<Mode>;
  return { roster, pairs, hooks, teamsFor };
}
