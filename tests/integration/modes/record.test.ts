import { afterEach, expect, test } from "vitest";
import { useMatch } from "../../../src/application/match";
import { replay, type Snapshot } from "../../../src/application/record";
import { decideIdle } from "../../../src/controllers";

const store = useMatch.getState;
const player = { character: "迪卢克", local: true };
const bot = { character: "琴", local: false };
const config = {
  mode: "训练模式",
  seed: 0,
  setup: {
    座位: [player, bot],
    初始局面: {
      座位: [{ 体力: 2, 手牌: ["普通攻击"] }, { 手牌: [] }],
      牌堆顶: ["闪避"],
    },
  },
};
afterEach(() => store().leave());
function saved(): Snapshot {
  const snapshot = store().snapshot();
  if (!snapshot) throw new Error("无快照");
  return JSON.parse(JSON.stringify(snapshot));
}
function checkReplay(snapshot: Snapshot) {
  const frames = [...replay(snapshot.record)];
  expect(frames).toHaveLength(snapshot.record.commands.length + 1);
  expect(frames.at(-1)?.state).toEqual(snapshot.state);
  expect(frames.flatMap((frame) => frame.events)).toEqual(snapshot.events);
}
test("固定种子与指定初始局面保留牌实例，牌堆操作和双方指令可逐步重放", async () => {
  await store().start(config, { 1: decideIdle });
  const { state, record } = saved();
  expect(record.config.seed).toBe(0);
  expect(state.fighters[0]).toMatchObject({
    hp: 2,
    hand: [{ kind: "普通攻击" }],
  });
  expect(state.deck[0].kind).toBe("闪避");
  const cards = [...state.deck, ...state.fighters[0].hand];
  expect(new Set(cards.map((card) => card.id)).size).toBe(cards.length);
  store().movePileCard("deck", -1, "hand");
  store().movePileCard("deck", state.deck[0].id, {
    kind: "swap",
    index: 1,
  });
  store().movePileCard("deck", state.deck[0].id, "hand");
  await store().submit({ kind: "draw", count: 0 });
  await store().submit({ kind: "end" });
  const final = saved();
  expect(final.record.commands.map((c) => c.seat)).toEqual([0, 0, 0, 0, 1, 1]);
  checkReplay(final);
});
test("等待亮将时 JSON 快照恢复后可继续同一结算", async () => {
  await store().start({
    mode: "国战模式",
    seed: 42,
    setup: {
      座位: [
        { ...bot, local: true, deputy: "迪卢克" },
        { character: "七七", deputy: "刻晴", local: false },
        { character: "莫娜", deputy: "阿贝多", local: false },
        { character: "霄宫", deputy: "八重神子", local: false },
      ],
    },
  });
  const before = saved();
  expect(before.state.decision?.seat).toBe(0);
  const action = store().game?.offers[0].action;
  if (!action) throw new Error("无亮将选项");
  await store().submit(action);
  const after = saved();
  expect(after.record.commands.length).toBeGreaterThan(
    before.record.commands.length,
  );
  store().leave();
  store().restore(before);
  await store().submit(action);
  expect(saved()).toEqual(after);
  checkReplay(after);
});
test("无牌堆管理权限的模式拒绝移动卡牌，非法初始局面不覆盖原局", async () => {
  await store().start({ ...config, mode: "单挑模式" });
  const before = saved();
  store().movePileCard("deck", before.state.deck[0].id, "hand");
  await store().start({
    ...config,
    setup: {
      座位: [player, bot],
      初始局面: { 座位: [{ 手牌: ["不存在的牌"] }, {}] },
    },
  });
  expect(store().error?.kind).toBe("illegalAction");
  expect(saved()).toEqual(before);
});
