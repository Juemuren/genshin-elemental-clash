import { pass, type Resolution, withPass } from "./core";
import { outcome } from "./mode";
import { type GeneralPair, isLocked } from "./rules";
import type { Offer, Seat, State } from "./types";

function reveal(game: Resolution, seat: number, mask: number) {
  const pairs = game.rules.mode.team?.generals?.pairs;
  if (!pairs) return;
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
    game.draw(seat, game.rules.mode.team?.play?.首次亮将摸牌 ?? 0);
  if (wasHidden && !game.state.result) {
    const result = outcome(game);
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
function isRevealed(
  pairs: readonly GeneralPair[],
  state: State,
  seat: number,
  skill: string,
) {
  const shown = state.generals?.[seat].shown ?? 0;
  return Boolean(
    (shown & 1 && pairs[seat].main.skills.includes(skill)) ||
      (shown & 2 && pairs[seat].second.skills.includes(skill)),
  );
}

export function initializeGenerals(game: Resolution) {
  const rule = game.rules.mode.team?.generals;
  if (!rule) return;
  const { pairs, revealOrder } = rule;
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
}
export function displayName(game: Resolution, seat: Seat) {
  const team = game.rules.mode.team;
  if (!team) return;
  const { seats } = team;
  if (!team.generals) return seats[seat].character;
  const shown = game.state.generals?.[seat].shown ?? 0;
  return (
    [
      shown & 1 ? seats[seat].character : undefined,
      shown & 2 ? seats[seat].deputy : undefined,
    ]
      .filter(Boolean)
      .join(" / ") || `暗将 · ${seat + 1}号位`
  );
}
export function prepareGenerals(game: Resolution, seat: Seat) {
  if (!game.rules.mode.team?.generals) return false;
  if (game.state.revealTurn === game.turnNumber) return false;
  const choices = revealOptions(game.state, seat);
  if (!choices.length) return false;
  game.state.revealTurn = game.turnNumber;
  game.waitFor({
    seat,
    title: { kind: "modePrompt", prompt: "选择是否亮将" },
    handler: { kind: "modeChoice" },
    options: withPass(choices.map(option), {
      ...pass,
      label: { kind: "modeOption", option: "不亮将" },
    }),
  });
  return true;
}
export function generalOffers(game: Resolution, seat: Seat) {
  const pairs = game.rules.mode.team?.generals?.pairs;
  if (!pairs) return [] as Offer[];
  if (game.state.phase !== "play") return [];
  const eligible = (skills: readonly string[]) =>
    skills.some((skill) => isLocked(game.rules.skills[skill]));
  const mainLock = eligible(pairs[seat].main.skills);
  const deputyLock = eligible(pairs[seat].second.skills);
  const choices = revealOptions(game.state, seat).filter((id) => {
    if (id === "main") {
      return mainLock;
    }
    if (id === "deputy") {
      return deputyLock;
    }
    return mainLock && deputyLock;
  });
  return choices.map(
    (id): Offer => ({
      key: id,
      label: option(id).label,
      action: { kind: "mode", option: id },
    }),
  );
}
export function chooseGeneral(game: Resolution, seat: Seat, id: string) {
  if (id === "main" || id === "deputy" || id === "both")
    reveal(game, seat, ({ main: 1, deputy: 2, both: 3 } as const)[id]);
}
export function grantsPointOnReveal(
  game: Resolution,
  seat: Seat,
  skill: string,
) {
  const pairs = game.rules.mode.team?.generals?.pairs;
  if (!pairs) return false;
  return (
    (pairs[seat].main.skills.includes(skill) ||
      pairs[seat].second.skills.includes(skill)) &&
    !isRevealed(pairs, game.state, seat, skill)
  );
}
export function revealSkill(game: Resolution, seat: Seat, skill: string) {
  const pairs = game.rules.mode.team?.generals?.pairs;
  if (!pairs) return;
  const isMain = pairs[seat].main.skills.includes(skill);
  const isDeputy = pairs[seat].second.skills.includes(skill);
  if ((isMain || isDeputy) && !isRevealed(pairs, game.state, seat, skill))
    reveal(game, seat, isMain ? 1 : 2);
}
export function mandatorySkill(game: Resolution, seat: Seat, skill: string) {
  const pairs = game.rules.mode.team?.generals?.pairs;
  if (!pairs) return !game.rules.mode.optionalLocked;
  return (
    (!pairs[seat].main.skills.includes(skill) &&
      !pairs[seat].second.skills.includes(skill)) ||
    isRevealed(pairs, game.state, seat, skill)
  );
}
