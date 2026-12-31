import type { DecisionRequest, PlayerState } from "@gec/controllers";
import { type Action, requireAt } from "@gec/engine/types";
import type { Outcome } from "./llm-statistics";

// 只保留可见资源，避免把整份局面、候选和手牌留在会话中。
function resources(state: PlayerState) {
  return state.fighters.map(({ fighter, handCount }) => ({
    hp: fighter.hp,
    sp: fighter.sp,
    ap: fighter.ap,
    hand: handCount,
    equipment: fighter.piles.装备区?.length ?? 0,
    statuses: fighter.statuses.join("、"),
    aura: fighter.aura,
    dead: fighter.dead,
    points: fighter.points,
  }));
}
type Resources = ReturnType<typeof resources>;

function changes(before: Resources, after: Resources) {
  return after.flatMap((next, seat) => {
    const prev = requireAt(before, seat, "上次可见资源");
    const delta: Record<string, number | string | boolean> = {};
    for (const key of ["hp", "sp", "ap", "hand", "equipment"] as const)
      if (next[key] !== prev[key]) delta[key] = next[key] - prev[key];
    if (next.dead !== prev.dead) delta.dead = !!next.dead;
    for (const key of ["statuses", "aura"] as const)
      if (next[key] !== prev[key]) delta[key] = next[key] || "无";
    for (const key of new Set([
      ...Object.keys(prev.points),
      ...Object.keys(next.points),
    ])) {
      const count = (next.points[key] ?? 0) - (prev.points[key] ?? 0);
      if (count) delta[key] = count;
    }
    return Object.keys(delta).length ? [{ seat, ...delta }] : [];
  });
}

export function decisionHistory() {
  let recent: string[] = [];
  let last: { after: Resources; entry: object } | undefined;

  function read(state: PlayerState) {
    if (!last) return [];
    const later = changes(last.after, resources(state));
    const line = JSON.stringify({
      ...last.entry,
      later: later.length ? later : undefined,
    });
    return [...recent, line];
  }

  function record(
    { state, prompt }: DecisionRequest,
    action: Action,
    after: PlayerState,
    source: Outcome,
  ) {
    const lines = read(state);
    // 到达上限后集中压缩，避免每次决策都让模型重建历史。
    recent = lines.length >= 8 ? lines.slice(-3) : lines;
    const card =
      action.kind === "play"
        ? state.player.hand.find((c) => c.id === action.card)?.kind
        : undefined;
    const result = resources(after);
    const delta = changes(resources(state), result);
    last = {
      after: result,
      entry: {
        round: state.round,
        phase: prompt.kind,
        action,
        card,
        source,
        delta: delta.length ? delta : undefined,
      },
    };
  }
  return { read, record };
}
