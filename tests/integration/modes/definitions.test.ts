import { describe, expect, it } from "vitest";
import { modeTemplates } from "../../../data/modes";
import { createMatch } from "../../../src/content/mode-match";
import { card } from "../../fixtures/training";

const player = { character: "迪卢克", local: true };
const jean = { character: "琴", local: false };
const qiqi = { character: "七七", local: false };

describe("mode declarations", () => {
  it("discovers mode definitions by their declared names", () => {
    expect([...modeTemplates.keys()]).toEqual(
      expect.arrayContaining([
        "训练模式",
        "单挑模式",
        "弑神模式",
        "身份模式",
        "国战模式",
      ]),
    );
    expect(modeTemplates.get("单挑模式")?.阵营.划分).toEqual({
      座次: ["先", "后"],
    });
  });

  it("passes the automatic first seat to the local duel player", () => {
    const match = createMatch("单挑模式", { 座位: [jean, player] });
    const { state } = match.start(42);
    expect(state.turn).toBe(1);
    expect(state.fighters[0].hand).toHaveLength(4);
    expect(match.legalActions(state, 0)).toEqual([]);
    expect(match.legalActions(state, 1).length).toBeGreaterThan(0);
  });

  it("alternates god and human turns starting in round three", () => {
    const match = createMatch("弑神模式", { 座位: [player, jean, qiqi, jean] });
    let { state } = match.start(42);
    for (let turn = 0; turn < 3; turn++) {
      const drawn = match.dispatch(state, { kind: "draw", count: 0 });
      expect(drawn.ok).toBe(true);
      const ended = match.dispatch(drawn.state, { kind: "end" });
      expect(ended.ok).toBe(true);
      state = ended.state;
    }
    expect(state.turn).toBe(0);
    expect(state.lastTurn).toBe(1);
    expect(state.round).toBe(3);
  });

  it("deals all identity seats and waits for the local rebel", () => {
    const match = createMatch("身份模式", {
      座位: [
        { ...jean, role: "主公" },
        { ...player, role: "反贼" },
        { ...qiqi, role: "内奸" },
      ],
    });
    const { state } = match.start(42);
    expect(state.turn).toBe(1);
    expect(state.fighters.map(({ hand }) => hand.length)).toEqual([4, 4, 4]);
  });

  it("runs a four-seat game using same-faction pairs", () => {
    const liyue = { ...qiqi, deputy: "刻晴" };
    const match = createMatch("国战模式", {
      座位: [
        { ...player, deputy: "琴" },
        { ...jean, deputy: "莫娜" },
        liyue,
        liyue,
      ],
      亮将顺序: [0, 1, 2, 3],
    });
    const { state } = match.start(42);
    expect(state.turn).toBe(0);
    expect(state.fighters).toHaveLength(4);
    expect(
      new Set(state.fighters.map(({ instanceId }) => instanceId)).size,
    ).toBe(4);
  });

  it("starts faction war with face-down generals and resolves the first reveal", () => {
    const match = createMatch("国战模式", {
      座位: [
        { ...player, deputy: "琴" },
        { ...jean, deputy: "莫娜" },
        { ...qiqi, deputy: "刻晴" },
        { ...qiqi, deputy: "刻晴" },
      ],
    });
    const { state } = match.start(42);
    expect(state.generals?.map(({ shown }) => shown)).toEqual([0, 0, 0, 0]);
    expect(state.decision?.handler.kind).toBe("modeChoice");
    const revealed = match.dispatch(state, {
      kind: "answer",
      option: "both",
      cards: [],
    });
    expect(revealed.ok).toBe(true);
    expect(revealed.state.generals?.[0].shown).toBe(3);
    expect(revealed.state.fighters[0].hand).toHaveLength(7);
    expect(match.teamsFor(revealed.state)[0]).toBe("蒙德");
    expect(revealed.state.phase).toBe("draw");
  });

  it("applies the card-scoped distance modifier to reach a distant target", () => {
    const match = createMatch("弑神模式", {
      座位: [{ ...player, character: "巴巴托斯" }, jean, qiqi, jean],
    });
    const { state } = match.start(42);
    state.fighters[0].hand = [card("普通攻击")];
    state.distances = { "0:2": 3 };
    const drawn = match.dispatch(state, { kind: "draw", count: 0 });
    expect(drawn.ok).toBe(true);
    expect(match.legalActions(drawn.state)).toContainEqual(
      expect.objectContaining({
        action: { kind: "play", card: 1000, target: 2 },
      }),
    );
    expect(drawn.state.distances?.["0:2"]).toBe(3);
  });
});
