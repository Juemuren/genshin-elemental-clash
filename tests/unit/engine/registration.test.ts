import { expect, test } from "vitest";
import * as z from "zod";
import { createEngine } from "../../../src/engine";
import {
  cardTargets,
  defineEffect,
  type Rulebook,
} from "../../../src/engine/rules";
import type { State } from "../../../src/engine/types";

test("引擎可使用外部注册的角色、卡牌和可恢复效果完成对局", async () => {
  const charge = defineEffect(
    "charge",
    z.number(),
    (game, seat, amount, answer) => {
      if (answer?.option === "charge") game.state.fighters[seat].ap += amount;
    },
  );
  const rules = {
    cards: {
      pulse: {
        cost: 2,
        attack: true,
        use: {
          play: {
            canTarget: cardTargets.opponentInRange,
            resolve(game, seat, target) {
              game.damage({
                source: seat,
                target,
                amount: 1,
                element: "pulse",
              });
            },
          },
        },
      },
    },
    characters: {
      sender: {
        hp: 3,
        ap: 1,
        element: "pulse",
        skills: ["charge"],
      },
      receiver: {
        hp: 2,
        ap: 0,
        element: "signal",
        skills: [],
      },
    },
    skills: {
      charge: {
        onStart(game, seat) {
          game.state.decision = {
            seat,
            title: { kind: "skill", skill: "charge" },
            options: [
              { id: "charge", label: { kind: "skill", skill: "charge" } },
            ],
            handler: charge.frame(seat, 1),
          };
        },
      },
    },
    statuses: {},
    points: {},
    rescueStatus: "濒死状态",
    effects: { charge },
    reaction: (previous, incoming) =>
      previous === "signal" && incoming === "pulse"
        ? { name: "resonance", bonus: { pulse: 1 } }
        : undefined,
    makeDeck: () => [{ id: 1, kind: "pulse", rank: 1, suit: "synthetic" }],
    mode: {
      initialHand: [1, 0],
      defeat: ["defeat", "victory"],
      surrenderRound: 3,
    },
  } satisfies Rulebook;
  const engine = createEngine(rules);
  const { state } = await engine.start(["sender", "receiver"], 12);
  const restored: State = JSON.parse(JSON.stringify(state));
  restored.fighters[1].aura = "signal";
  const charged = await engine.dispatch(restored, {
    kind: "answer",
    option: "charge",
    cards: [],
  });
  expect(charged.ok).toBe(true);
  const ready = await engine.dispatch(charged.state, {
    kind: "draw",
    count: 0,
  });
  expect(ready.ok).toBe(true);
  const played = await engine.dispatch(ready.state, {
    kind: "play",
    card: 1,
    target: 1,
  });
  expect(played.ok).toBe(true);
  expect(played.events.map((event) => event.message)).toContainEqual({
    kind: "reacted",
    reaction: "resonance",
  });
  expect(played.state.result).toBe("victory");
});
