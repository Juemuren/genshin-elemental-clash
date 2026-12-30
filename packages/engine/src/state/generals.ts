import { pass, withPass } from "../actions/options";
import type { GameQuery, Resolution } from "../resolution/core";
import { type GeneralPair, isLocked, requireSkillRule } from "../rules/rules";
import type { Offer, Seat, State } from "../types";
import { fighterAt, requireAt } from "../types";
import { drawCards } from "./cards";
import { changePoints } from "./resources";
import { outcome } from "./teams";

function reveal(game: Resolution, seat: number, mask: number) {
  const pairs = game.rules.mode.team?.generals?.pairs;
  if (!pairs) return;
  const generals = game.state.generals?.[seat];
  if (!generals || (generals.shown & mask) === mask) return;
  const previouslyShown = generals.shown;
  const wasHidden = previouslyShown === 0;
  const pair = requireAt(pairs, seat, "武将组合");
  generals.shown |= mask;
  fighterAt(game.state.fighters, seat).element =
    generals.shown & 1 ? pair.main.element : pair.second.element;
  if (wasHidden) {
    game.state.revealedSeats ??= [];
    game.state.revealedSeats.push(seat);
  }
  game.log({ kind: "revealed", character: game.characterRef(seat) }, [seat]);
  const skills = (shown: number) =>
    new Set([
      ...(shown & 1 ? pair.main.skills : []),
      ...(shown & 2 ? pair.second.skills : []),
    ]);
  const before = skills(previouslyShown);
  for (const skill of skills(generals.shown)) {
    const point = requireSkillRule(game.rules, skill).pointCost;
    if (point && !before.has(skill)) changePoints(game, seat, point, 1);
  }
  if (generals.shown === 3)
    for (const [name, count] of Object.entries(pair.bonus))
      changePoints(game, seat, name, count);
  if (wasHidden && game.state.revealedSeats?.length === 1)
    drawCards(game, seat, game.rules.mode.team?.play?.首次亮将摸牌 ?? 0);
  if (wasHidden && !game.state.result) {
    const result = outcome(game);
    if (result)
      game.finish(
        result,
        {
          kind: "revealed",
          character: game.characterRef(seat),
        },
        seat,
      );
  }
}

const labels = {
  main: "亮出主将",
  deputy: "亮出副将",
  both: "亮出双将",
};
const option = (id: keyof typeof labels) => ({
  id,
  label: { kind: "modeOption" as const, option: labels[id] },
});
function revealOptions(state: Pick<State, "generals">, seat: number) {
  const shown = state.generals?.[seat]?.shown ?? 0;
  return [
    ...((shown & 1) === 0 ? ["main" as const] : []),
    ...((shown & 2) === 0 ? ["deputy" as const] : []),
    ...(shown === 0 ? ["both" as const] : []),
  ];
}
function isRevealed(
  pair: GeneralPair,
  state: Pick<State, "generals">,
  seat: number,
  skill: string,
) {
  const shown = state.generals?.[seat]?.shown ?? 0;
  return Boolean(
    (shown & 1 && pair.main.skills.includes(skill)) ||
      (shown & 2 && pair.second.skills.includes(skill)),
  );
}

export function initializeGenerals(game: Resolution) {
  const rule = game.rules.mode.team?.generals;
  if (!rule) return;
  const { pairs, revealOrder } = rule;
  game.state.generals = pairs.map((pair, seat) => {
    const shown = revealOrder?.includes(seat) ? 3 : 0;
    const { points } = fighterAt(game.state.fighters, seat);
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
  const player = requireAt(team.seats, seat, "模式座位");
  if (!team.generals) return player.character;
  const shown = game.state.generals?.[seat]?.shown ?? 0;
  return (
    [
      shown & 1 ? player.character : undefined,
      shown & 2 ? player.deputy : undefined,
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
export function generalOffers(game: GameQuery, seat: Seat) {
  const pairs = game.rules.mode.team?.generals?.pairs;
  if (!pairs) return [] as Offer[];
  if (game.state.phase !== "play") return [];
  const pair = requireAt(pairs, seat, "武将组合");
  const eligible = (skills: readonly string[]) =>
    skills.some((skill) => isLocked(requireSkillRule(game.rules, skill)));
  const mainLock = eligible(pair.main.skills);
  const deputyLock = eligible(pair.second.skills);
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
  game: GameQuery,
  seat: Seat,
  skill: string,
) {
  const pairs = game.rules.mode.team?.generals?.pairs;
  if (!pairs) return false;
  const pair = requireAt(pairs, seat, "武将组合");
  return (
    (pair.main.skills.includes(skill) || pair.second.skills.includes(skill)) &&
    !isRevealed(pair, game.state, seat, skill)
  );
}
export function revealSkill(game: Resolution, seat: Seat, skill: string) {
  const pairs = game.rules.mode.team?.generals?.pairs;
  if (!pairs) return;
  const pair = requireAt(pairs, seat, "武将组合");
  const isMain = pair.main.skills.includes(skill);
  const isDeputy = pair.second.skills.includes(skill);
  if ((isMain || isDeputy) && !isRevealed(pair, game.state, seat, skill))
    reveal(game, seat, isMain ? 1 : 2);
}
export function mandatorySkill(game: Resolution, seat: Seat, skill: string) {
  const pairs = game.rules.mode.team?.generals?.pairs;
  if (!pairs) return !game.rules.mode.optionalLocked;
  const pair = requireAt(pairs, seat, "武将组合");
  return (
    (!pair.main.skills.includes(skill) &&
      !pair.second.skills.includes(skill)) ||
    isRevealed(pair, game.state, seat, skill)
  );
}
