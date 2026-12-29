import { characterInfo } from "@gec/content/characters";
import { characterPool, deputiesFor } from "@gec/content/mode-setup";
import type { DecisionRequest, SearchRules } from "@gec/controllers";
import { modeTemplates } from "@gec/data/modes";
import type { SettledState } from "@gec/engine/control";
import { shuffle } from "@gec/engine/core";
import { fighterAt, requireAt } from "@gec/engine/types";
import { createExecution } from "../execution";

const pool = characterPool("原神");
const pairs = pool.flatMap((character) =>
  deputiesFor(character, pool).map((deputy) => {
    const a = characterInfo(character);
    const b = characterInfo(deputy);
    return {
      character,
      deputy,
      hp: Math.floor((a.hp + b.hp) / 2),
      ap: Math.floor((a.ap + b.ap) / 2),
    };
  }),
);

// 每次采样只用当前座位可见的身份、武将和公开上限补全开局。
export function searchRules(
  { state: view }: DecisionRequest,
  state: SettledState,
  seed: number,
): SearchRules {
  const { mode, fighters } = view;
  const random = { seed };
  const division = modeTemplates.get(mode)?.阵营.划分;
  const distribution =
    division && "身份表" in division
      ? division.身份表[fighters.length]
      : undefined;
  const roles = Object.entries(distribution ?? {}).flatMap(([role, count]) =>
    Array<string>(count - fighters.filter((f) => f.role === role).length).fill(
      role,
    ),
  );
  shuffle(random, roles);
  if (view.player.generals) {
    state.generals = fighters.map((f) => ({ shown: f.generals?.shown ?? 0 }));
  }
  const seats = fighters.map((f, i) => {
    const local = i === view.seat;
    if (!f.generals)
      return {
        character: f.character ?? f.fighter.character,
        role: f.role ?? roles.pop(),
        local,
      };
    const choices = pairs.filter(
      (p) =>
        (!f.character || f.character === p.character) &&
        (!f.deputy || f.deputy === p.deputy) &&
        ((f.character && f.deputy) || (p.hp === f.hp && p.ap === f.ap)),
    );
    shuffle(random, choices);
    const { character, deputy } = requireAt(choices, 0, "可用双将");
    const fighter = fighterAt(state.fighters, i);
    fighter.character = `双将-${i}`;
    fighter.instanceId = `${character}-${i}`;
    fighter.element ??= characterInfo(character).element;
    return { character, deputy, local };
  });
  state.seed = random.seed;
  const { request, act, engine } = createExecution(
    mode,
    { 座位: seats },
    { continueAfterElimination: true },
  );
  return {
    teamsFor: engine.teamsFor,
    request(state) {
      if (state.result) return;
      const current = request(state, state.decision?.seat ?? state.turn);
      if (!current) throw new Error("模拟缺少决策");
      return current;
    },
    async advance(state, action) {
      const result = await act(
        state,
        state.decision?.seat ?? state.turn,
        action,
      );
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.state;
    },
  };
}
