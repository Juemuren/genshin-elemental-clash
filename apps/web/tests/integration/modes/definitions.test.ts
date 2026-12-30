import { decideIdle } from "@gec/ai";
import { fighterAt } from "@gec/engine/types";
import { assert, describe, expect, it } from "vitest";
import { createMatch } from "../../../src/application/match/session";
import { matchStore } from "../../../src/application/match/store";
import { card } from "../../fixtures/training";

const player = { character: "迪卢克", local: true };
const jean = { character: "琴", local: false };
const qiqi = { character: "七七", local: false };

describe("mode declarations", () => {
  it("passes the automatic first seat to the local duel player", async () => {
    const match = createMatch("单挑模式", { 座位: [jean, player] });
    const { state } = await match.start(42);
    expect(state.turn).toBe(1);
    expect(fighterAt(state.fighters, 0).hand).toHaveLength(4);
    expect(match.legalActions(state, 0)).toEqual([]);
    expect(match.legalActions(state, 1).length).toBeGreaterThan(0);
  });

  it("alternates god and human turns starting in round three", async () => {
    const match = createMatch("弑神模式", { 座位: [player, jean, qiqi, jean] });
    let { state } = await match.start(42);
    for (let turn = 0; turn < 3; turn++) {
      const drawn = await match.dispatch(state, { kind: "draw", count: 0 });
      expect(drawn.ok).toBe(true);
      const ended = await match.dispatch(drawn.state, { kind: "end" });
      assert(ended.ok);
      state = ended.state;
    }
    expect(state.turn).toBe(0);
    expect(state.lastTurn).toBe(1);
    expect(state.round).toBe(3);
  });

  it("deals all identity seats and waits for the local rebel", async () => {
    const match = createMatch("身份模式", {
      座位: [
        { ...jean, role: "主公" },
        { ...player, role: "反贼" },
        { ...qiqi, role: "内奸" },
      ],
    });
    const { state } = await match.start(42);
    expect(state.turn).toBe(1);
    expect(state.fighters.map(({ hand }) => hand.length)).toEqual([4, 4, 4]);
  });

  it("starts faction war with face-down generals and resolves the first reveal", async () => {
    const match = createMatch("国战模式", {
      座位: [
        { ...player, deputy: "琴" },
        { ...jean, deputy: "莫娜" },
        { ...qiqi, deputy: "刻晴" },
        { ...qiqi, deputy: "刻晴" },
      ],
    });
    const { state } = await match.start(42);
    expect(state.generals?.map(({ shown }) => shown)).toEqual([0, 0, 0, 0]);
    expect(state.decision?.handler.kind).toBe("modeChoice");
    const revealed = await match.dispatch(state, {
      kind: "answer",
      option: "both",
      cards: [],
    });
    expect(revealed.ok).toBe(true);
    expect(revealed.state.generals?.[0]?.shown).toBe(3);
    expect(fighterAt(revealed.state.fighters, 0).hand).toHaveLength(7);
    expect(match.teamsFor(revealed.state)[0]).toBe("蒙德");
    expect(revealed.state.phase).toBe("draw");
  });

  it("applies the card-scoped distance modifier to reach a distant target", async () => {
    const match = createMatch("弑神模式", {
      座位: [{ ...player, character: "巴巴托斯" }, jean, qiqi, jean],
    });
    const { state } = await match.start(42);
    fighterAt(state.fighters, 0).hand = [card("普通攻击")];
    state.distances = { "0:2": 3 };
    const drawn = await match.dispatch(state, { kind: "draw", count: 0 });
    expect(drawn.ok).toBe(true);
    expect(match.legalActions(drawn.state)).toContainEqual(
      expect.objectContaining({
        action: { kind: "play", card: 1000, target: 2 },
      }),
    );
    expect(drawn.state.distances?.["0:2"]).toBe(3);
  });

  it("offers both adjacent seats and takes a card across the seating boundary", async () => {
    const match = createMatch("弑神模式", {
      座位: [player, qiqi, qiqi, qiqi],
    });
    const { state } = await match.start(42);
    const snatch = card("顺手牵羊");
    const taken = card("普通攻击", 1001);
    fighterAt(state.fighters, 0).hand = [snatch];
    fighterAt(state.fighters, 3).hand = [taken];
    const drawn = await match.dispatch(state, { kind: "draw", count: 0 });
    expect(drawn.ok).toBe(true);
    const targets = match
      .legalActions(drawn.state)
      .flatMap(({ action }) =>
        action.kind === "play" && action.card === snatch.id
          ? [action.target]
          : [],
      );
    expect(targets).toEqual([1, 3]);

    const response = await match.dispatch(drawn.state, {
      kind: "play",
      card: snatch.id,
      target: 3,
    });
    expect(response.state.decision).toMatchObject({
      title: { kind: "useTrickResponse" },
      options: [{ id: "pass" }],
    });
    const played = await match.dispatch(response.state, {
      kind: "answer",
      option: "pass",
      cards: [],
    });
    expect(played.ok).toBe(true);
    expect(played.state.decision).toMatchObject({
      title: { kind: "selectCards" },
      options: [{ id: "confirm", label: { kind: "confirmCardSelection" } }],
      preview: [{ id: taken.id, faceDown: true }],
    });
    const resolved = await match.dispatch(played.state, {
      kind: "answer",
      option: "confirm",
      cards: [taken.id],
    });
    expect(resolved.ok).toBe(true);
    expect(fighterAt(resolved.state.fighters, 0).hand).toContainEqual(taken);
    expect(fighterAt(resolved.state.fighters, 3).hand).toEqual([]);
    expect(resolved.state.discard).not.toContainEqual(taken);
    expect(resolved.events).toContainEqual(
      expect.objectContaining({
        message: expect.objectContaining({ kind: "gainedCardsFrom", count: 1 }),
      }),
    );
  });
});

it("等待人机时可切换本地手牌，轮到本地角色时自动跟随", async () => {
  const { start, leave, switchSeat } = matchStore.getState();
  const viewed: number[] = [];
  let hand: number[] = [];
  try {
    await start(
      {
        mode: "弑神模式",
        seed: 42,
        setup: { 座位: [jean, player, qiqi, { ...jean, local: true }] },
      },
      {
        0: (request) => {
          viewed.push(matchStore.getState().game?.seat ?? -1);
          switchSeat(3);
          switchSeat(2);
          const { game } = matchStore.getState();
          expect(game?.seat).toBe(3);
          hand = game?.player.hand.map((card) => card.id) ?? [];
          expect(game?.offers).toEqual([]);
          return decideIdle(request);
        },
      },
    );
    expect(matchStore.getState().failure).toBeUndefined();
    expect(hand).toEqual(
      matchStore
        .getState()
        .snapshot()
        ?.state.fighters[3]?.hand.map((card) => card.id),
    );
    expect(viewed.slice(0, 2)).toEqual([1, 3]);
    expect(matchStore.getState().game?.seat).toBe(1);
    expect(matchStore.getState().game?.offers.length).toBeGreaterThan(0);
  } finally {
    leave();
  }
});
