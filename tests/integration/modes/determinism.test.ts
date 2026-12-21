import { createModeMatch } from "@gec/content/mode-match";
import type { Action, State } from "@gec/engine/types";
import { requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";

function serialized<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function inventory(state: State) {
  const pending = state.decision;
  return [
    ...state.deck,
    ...state.discard,
    ...state.fighters.flatMap((f) => [
      ...f.hand,
      ...Object.values(f.piles).flat(),
    ]),
    ...state.stack.flatMap((frame) =>
      frame.kind === "judgeResult" ? [frame.card] : [],
    ),
    ...(pending?.handler.kind === "replaceEquipment"
      ? [pending.handler.card]
      : []),
  ]
    .map((c) => c.id)
    .sort((a, b) => a - b);
}

for (const character of ["迪卢克", "八重神子"]) {
  test(character +
    " 的生成指令序列在每步读档后保持确定性和牌实例守恒", async () => {
    const match = createModeMatch("单挑模式", {
      座位: [
        { character, local: true },
        { character: "琴", local: false },
      ],
    });
    for (let seed = 0; seed < 16; seed++) {
      let random = seed + 1;
      const choose = (count: number) => {
        random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
        return Math.floor((random / 2 ** 32) * count);
      };
      let { state } = await match.start(seed);
      let restored = serialized(state);
      const cards = inventory(state);
      expect(new Set(cards).size).toBe(cards.length);
      const trace: { seat: number; action: Action }[] = [];
      try {
        for (let i = 0; i < 24 && !state.result; i++) {
          const before = JSON.stringify(state);

          const moves = [0, 1].flatMap((seat) => {
            const options = match.actionsAt(state, seat);
            expect(serialized(match.actionsAt(restored, seat))).toEqual(
              serialized(options),
            );
            return options.offers
              .filter((o) => o.action.kind !== "surrender")
              .map((offer) => ({ seat, offer }));
          });
          expect(moves.length).toBeGreaterThan(0);
          const {
            seat,
            offer: { action, selection },
          } = requireAt(moves, choose(moves.length), "可执行指令");
          const input =
            selection && "cards" in action
              ? { ...action, cards: selection.cards.slice(0, selection.count) }
              : action;
          trace.push({ seat, action: input });
          const invalid = await match.dispatch(
            state,
            { kind: "draw", count: -1 - choose(10) },
            seat,
          );
          expect(invalid.ok).toBe(false);
          expect(invalid.state).toBe(state);
          expect(invalid.events).toEqual([]);
          const next = await match.dispatch(state, input, seat);
          if (!next.ok) throw new Error("合法候选被拒绝");
          expect(JSON.stringify(state)).toBe(before);
          const replay = await match.dispatch(
            restored,
            serialized(input),
            seat,
          );
          if (!replay.ok) throw new Error("读档后合法候选被拒绝");
          expect(serialized(replay)).toEqual(serialized(next));
          restored = serialized(replay.state);
          if (next.state.decision?.handler.kind === "replaceEquipment") {
            const ended = await match.dispatch(
              { ...next.state, round: 99 },
              { kind: "surrender" },
            );
            expect(ended.state.result).toBeDefined();
            expect(inventory(ended.state)).toEqual(cards);
          }
          expect(inventory(next.state)).toEqual(cards);
          state = next.state;
        }
      } catch (cause) {
        throw new Error(JSON.stringify({ seed, trace }), { cause });
      }
    }
  }, 30000);
}
