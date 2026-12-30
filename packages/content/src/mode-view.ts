import { modeTemplates } from "@gec/data/modes";
import type {
  ActionPrompt,
  Card,
  Fighter,
  NonEmptyArray,
  Offer,
  Phase,
  PreviewCard,
  State,
} from "@gec/engine/types";
import { fighterAt, hiddenCard, requireAt } from "@gec/engine/types";
import type { createModeMatch } from "./mode-match";
import type { storyObjective } from "./story";

export interface VisibleSeat {
  fighter: Omit<Fighter, "hand" | "piles"> & {
    piles: Record<string, PreviewCard[]>;
  };
  character?: string;
  deputy?: string;
  role?: string;
  team?: string;
  hidden: boolean;
  handCount: number;
  hp: number;
  ap: number;
  skills: string[];
  generals?: { shown: number };
}

export interface Player extends VisibleSeat {
  hand: Card[];
}

export interface PlayerState {
  turnNumber?: number;
  // 仅保留本人技能的发动时段，不携带结算器记录的选牌实例。
  activations?: Omit<NonNullable<State["activations"]>[number], "cards">[];
  mode: string;
  objective: string | ReturnType<typeof storyObjective>;
  seat: number;
  turn: number;
  lastTurn?: number;
  revealedSeats?: number[];
  round: number;
  phase: Phase;
  player: Player;
  fighters: VisibleSeat[];
  deckCount: number;
  discardCount: number;
}

export interface DecisionRequest {
  publicPlay?: {
    before: PlayerState;
    card: number;
    targets: number[];
    conversion?: { skill: string; as: string; materials: number[] };
  };
  prompt: ActionPrompt;
  offers: NonEmptyArray<Offer>;
  state: PlayerState;
}

type Match = ReturnType<typeof createModeMatch>;

// 阶段和回合次数需要保留本回合的每次发动。更早的发动仅用于查询是否曾发动。
function visibleActivations(state: State, seat: number) {
  if (!state.activations?.length) return;
  const turnNumber =
    state.turnNumber ??
    (state.round - 1) * state.fighters.length + state.turn + 1;
  const past = new Set<string>();
  const entries: NonNullable<PlayerState["activations"]> = [];
  for (const { seat: owner, skill, phase, turn, round } of state.activations) {
    if (owner !== seat) continue;
    if (turn !== turnNumber) {
      if (past.has(skill)) continue;
      past.add(skill);
    }
    entries.push({ seat, skill, phase, turn, round });
  }
  return entries;
}

export function projectSeat(
  mode: string,
  match: Omit<Match, "actionsAt">,
  state: State,
  seat: number,
  canSee = (index: number) => index === seat,
): PlayerState {
  const teams = match.teamsFor(state);
  const fighters = state.fighters.map((fighter, index) => {
    const info = requireAt(match.seats, index, "对局座位");
    const local = canSee(index);
    const { hand, ...publicFighter } = fighter;
    const generals = state.generals?.[index];
    const shown = generals?.shown ?? 0;
    const hidden = Boolean(generals && !local && shown === 0);
    const visibleTeam = () => {
      if (generals && shown) {
        const team = requireAt(teams, index, "阵营");
        if (team.startsWith("野心家-")) {
          return "野心家";
        }
        return team;
      }
      return undefined;
    };
    return {
      fighter: {
        ...publicFighter,
        character: generals && !local ? "" : fighter.character,
        instanceId: generals && !local ? undefined : fighter.instanceId,
        element: hidden ? undefined : match.elementAt(state, index),
        piles: Object.fromEntries(
          Object.entries(publicFighter.piles).map(([name, cards]) => [
            name,
            cards.map((card) =>
              card.faceDown && card.placedBy !== seat ? hiddenCard(card) : card,
            ),
          ]),
        ),
      },
      character: !generals || local || shown & 1 ? info.character : undefined,
      deputy: !generals || local || shown & 2 ? info.deputy : undefined,
      hidden,
      generals,
      team: visibleTeam(),
      handCount: hand.length,
      role: local || match.rolePublic(state, index) ? info.role : undefined,
      hp: fighter.hpLimit ?? info.rule.hp,
      ap: fighter.apLimit ?? info.rule.ap,
      skills: local ? match.skillIdsAt(state, index) : [],
    };
  });
  const activations = canSee(seat)
    ? visibleActivations(state, seat)
    : undefined;
  return {
    ...(state.turnNumber !== undefined && { turnNumber: state.turnNumber }),
    ...(activations?.length && { activations }),
    mode,
    objective: match.objectiveAt(state, seat),
    seat,
    fighters,
    player: {
      ...fighterAt(fighters, seat),
      hand: fighterAt(state.fighters, seat).hand,
    },
    turn: state.turn,
    lastTurn: state.lastTurn,
    revealedSeats: state.revealedSeats,
    round: state.round,
    phase: state.phase,
    deckCount: state.deck.length,
    discardCount: state.discard.length,
  };
}

export function decisionRequest(
  mode: string,
  match: Match,
  state: State,
  seat: number,
): DecisionRequest | undefined {
  const { prompt, offers } = match.actionsAt(state, seat);
  if (!prompt) return;
  return structuredClone({
    prompt,
    offers,
    state: projectSeat(mode, match, state, seat),
  });
}

// 只比较当前座位可见的阵营信息。身份战术由策略决定。
export function visibleRelation(view: PlayerState, seat: number) {
  if (seat === view.seat) return "ally";
  const division = modeTemplates.get(view.mode)?.阵营.划分;
  if (!division) return "unknown";
  const target = fighterAt(view.fighters, seat);
  if ("按关卡" in division)
    return view.player.role === target.role ? "ally" : "enemy";
  if ("座次" in division)
    return division.座次[seat] === division.座次[view.seat] ? "ally" : "enemy";
  if ("身份表" in division) {
    const a = view.player.role;
    const b = target.role;
    if (!a || !b) return "unknown";
    return a === b ||
      division.同阵营.some((group) => group.includes(a) && group.includes(b))
      ? "ally"
      : "enemy";
  }
  if ("同势力为同阵营" in division) {
    const a = view.player.team;
    const b = target.team;
    if (!a || !b) return "unknown";
    return a === b && a !== "野心家" ? "ally" : "enemy";
  }
  return division satisfies never;
}

// 只能依据公开身份和本人目标推断关键角色落败的影响，不能检查其它存活者的暗身份。
export function targetGoal(view: PlayerState, seat: number) {
  const relation = visibleRelation(view, seat);
  const mode = modeTemplates.get(view.mode);
  const rule = mode?.结束.关键角色落败;
  const division = mode?.阵营.划分;
  const role = view.player.role;
  if (!rule || !division || !("身份表" in division) || !role)
    return { relation, objective: "standard" as const, key: false };
  const key = fighterAt(view.fighters, seat).role === rule.角色;
  const team =
    division.同阵营.find((group) => group.includes(role))?.[0] ?? role;
  if (role === rule.单挑对手) {
    const duel = view.fighters.filter((f) => !f.fighter.dead).length === 2;
    return {
      relation,
      objective: duel ? ("duel" as const) : ("reachDuel" as const),
      key,
    };
  }
  if (team === rule.其余情况胜方)
    return { relation, objective: "defeatKey" as const, key };
  return { relation, objective: "defendKey" as const, key };
}
