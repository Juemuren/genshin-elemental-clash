import { fighterAt } from "@gec/engine/types";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { expect, test } from "vitest";
import {
  duel,
  present,
  publicLog,
} from "../../../src/features/session/multiplayer/duel";
import {
  Network,
  type PeerHandlers,
  shareSignal,
} from "../../../src/features/session/multiplayer/peer";
import { createRoom } from "../../../src/features/session/multiplayer/room";
import { createSession, matchStore } from "../../../src/features/session/store";
import { liveRandom } from "../../../src/shared/runtime/services";

test("单挑按决策座位校验，过期操作不改变局面", async () => {
  const { frame, submit } = await duel("迪卢克", "琴", 42);
  const draw = { revision: 0, action: { kind: "draw", count: 0 } };
  const initial = frame(1);
  expect(initial.game.offers).toEqual([]);
  expect(fighterAt(initial.game.fighters, 0).fighter).not.toHaveProperty(
    "hand",
  );
  expect(initial.game.player.hand).toHaveLength(4);
  expect(JSON.stringify(initial)).not.toMatch(
    /"(seed|deck|stack|discard|editablePiles|handler)":/,
  );
  expect(await submit(1, draw)).toBe(false);
  expect(await submit(0, { ...draw, seat: 1 })).toBe(false);
  expect(
    await submit(0, { revision: 0, action: { kind: "draw", count: 99 } }),
  ).toBe(false);
  expect(frame(1)).toEqual(initial);
  let revision = 0;
  for (const seat of [0, 1, 0, 1] as const) {
    expect(
      await submit(seat, { revision: revision++, action: draw.action }),
    ).toBe(true);
    expect(
      await submit(seat, { revision: revision++, action: { kind: "end" } }),
    ).toBe(true);
  }
  expect(await submit(0, draw)).toBe(false);
  expect(
    await submit(0, {
      revision: revision++,
      action: { kind: "mode", option: "offerTruce" },
    }),
  ).toBe(true);
  const remote = frame(1);
  expect(remote.game.turn).toBe(0);
  expect(remote.game.waitingFor).toBeUndefined();
  expect(frame(0).game.offers).toEqual([]);
  const response = {
    revision,
    action: remote.game.offers.find((o) => o.action.kind === "answer")?.action,
  };
  expect(await submit(0, response)).toBe(false);
  expect(await submit(1, response)).toBe(true);
  expect(await submit(1, response)).toBe(false);
  expect(frame(0).game.result).toBe("draw");
  expect(frame(1).game.result).toBe("draw");
});

test("联机费用只覆盖自己的手牌，预览其它明牌时允许缺项", async () => {
  const { frame } = await duel("迪卢克", "琴", 42);
  const own = frame(0);
  const [hand] = own.game.player.hand;
  const [other] = frame(1).game.player.hand;
  if (!hand || !other) throw new Error("缺少起手牌");
  const { game } = present(own);
  expect(game.cost(hand)).toBeTypeOf("number");
  expect(game.cost(other)).toBeUndefined();
  expect(() => present({ ...own, costs: {} }).game.cost(hand)).toThrow(
    "联机手牌缺少费用",
  );
});

test("手机公布移动网络地址时回信保留原路径并补充热点地址", async () => {
  const lines = [
    "v=0",
    "m=application 9 UDP/DTLS/SCTP webrtc-datachannel",
    "a=candidate:1 1 udp 2113937151 10.142.143.138 37290 typ host generation 0",
    "a=candidate:2 1 udp 2113937150 2001:db8::1 59813 typ host",
    "a=candidate:3 1 tcp 1518280447 10.142.143.138 9 typ host tcptype active",
    "a=end-of-candidates",
    "",
  ];
  const code = JSON.stringify({ type: "answer", sdp: lines.join("\r\n") });
  const ip = "10.127.134.92";
  const { text, canOverride } = shareSignal(code, ip);
  expect(canOverride).toBe(true);
  const output = JSON.parse(text).sdp.split("\r\n");
  expect(output).toHaveLength(lines.length + 1);
  expect(output.splice(3, 1)[0]).toMatch(
    /^a=candidate:\S+ 1 udp \d+ 10\.127\.134\.92 37290 typ host generation 0$/,
  );
  expect(output).toEqual(lines);
  expect(shareSignal(text, ip).text).toBe(text);
  expect(shareSignal(code, "").text).toBe(code);
});

test.each([0, 1] as const)(
  "座位 %i 发动雷樱后双方都能看到发动与置牌",
  async (seat) => {
    const other = seat === 0 ? 1 : 0;
    const { frame, submit } = await duel(
      seat === 0 ? "八重神子" : "琴",
      seat === 1 ? "八重神子" : "琴",
      seat === 1 ? 1 : 42,
    );
    if (seat === 1) {
      expect(
        await submit(0, { revision: 0, action: { kind: "draw", count: 0 } }),
      ).toBe(true);
      expect(await submit(0, { revision: 1, action: { kind: "end" } })).toBe(
        true,
      );
    }
    expect(
      await submit(seat, {
        revision: frame(seat).revision,
        action: { kind: "draw", count: 0 },
      }),
    ).toBe(true);
    const { revision, game } = frame(seat);
    const offer = game.offers.find(
      (o) => o.action.kind === "skill" && o.action.skill === "雷樱",
    );
    const card = offer?.selection?.cards[0];
    expect(card).toBeDefined();
    const command = { revision, action: { ...offer?.action, cards: [card] } };
    const results = await Promise.all([
      submit(seat, command),
      submit(seat, command),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await submit(seat, command)).toBe(false);
    expect(frame(seat).game.player.hand).toHaveLength(
      game.player.hand.length - 1,
    );
    expect(frame(seat).game.player.hand.some((c) => c.id === card)).toBe(false);
    for (const viewer of [seat, other] as const) {
      const next = frame(viewer);
      expect(next.revision).toBe(revision + 1);
      expect(fighterAt(next.game.fighters, seat).fighter.ap).toBe(
        game.player.fighter.ap - 1,
      );
      expect(
        fighterAt(next.game.fighters, other).fighter.piles.樱,
      ).toMatchObject([{ id: card }]);
      const header = next.events.find(
        (e) =>
          e.message.kind === "skillActivated" && e.message.skill === "雷樱",
      );
      expect(header).toBeDefined();
      expect(
        next.events.find((e) => e.message.kind === "placedAbove")?.activationId,
      ).toBe(header?.id);
      expect(next.events.map((e) => e.message)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "skillActivated", skill: "雷樱" }),
          expect.objectContaining({
            kind: "placedAbove",
            pile: "樱",
            materials: [expect.objectContaining({ id: card })],
          }),
        ]),
      );
    }
  },
);

test("联机重复快照和暂停恢复不解除提交锁，旧拒绝不能覆盖重试", async () => {
  const { frame } = await duel("迪卢克", "琴", 42);
  const requests: unknown[] = [];
  let receive: PeerHandlers["receive"] = () => {
    throw Error("未接入");
  };
  const network = Layer.succeed(Network, {
    open: (_, handlers) =>
      Effect.sync(() => {
        receive = handlers.receive;
        return {
          local: async () => "",
          accept: async () => "",
          connect: async () => {},
          close() {},
          report: () => "",
          send(input: unknown) {
            requests.push(input);
          },
        };
      }),
  });
  let updates = 0;
  const room = await createRoom(
    false,
    () => {
      updates++;
    },
    () => {},
    Layer.mergeAll(network, liveRandom),
  );
  const snapshot = {
    version: 1,
    round: 1,
    phase: 1,
    id: 1,
    mode: "单挑模式",
    randomSeats: false,
    seats: [1, 0].map((player) => ({ player, offline: false, roles: [] })),
    swaps: [],
    available: false,
    owners: [1, 0],
    acting: 0,
    frames: [frame(0)],
  };
  async function refresh(paused = false, submission?: number) {
    const next = updates + 1;
    receive({
      state: { ...snapshot, paused },
      rejected: submission !== undefined,
      submission,
    });
    await expect.poll(() => updates).toBe(next);
  }
  const send = () => matchStore.getState().submit({ kind: "draw", count: 0 });
  try {
    await refresh();
    await send();
    await refresh(true);
    await refresh();
    await send();
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ op: { submission: 1 } });
    await refresh(false, 1);
    expect(matchStore.getState().busy).toBe(false);
    expect(requests).toHaveLength(1);
    await send();
    receive({
      state: { ...snapshot, paused: false },
      rejected: true,
      submission: 1,
    });
    await refresh();
    expect(matchStore.getState().busy).toBe(true);
    await send();
    expect(requests).toHaveLength(2);
    await refresh(false, 2);
    expect(matchStore.getState().busy).toBe(false);
  } finally {
    room.close();
  }
});

test("联机拼点同时提交", async () => {
  const { frame, submit, acting } = await duel("迪卢克", "琴", 17);
  const leaf = frame(0).game.player.hand.find((c) => c.kind === "蔓生飞叶");
  if (!leaf) throw new Error("缺少蔓生飞叶");
  expect(
    await submit(0, { revision: 0, action: { kind: "draw", count: 0 } }),
  ).toBe(true);
  expect(
    await submit(0, {
      revision: 1,
      action: { kind: "play", card: leaf.id, target: 1 },
    }),
  ).toBe(true);
  for (let i = 0; i < 4 && !frame(0).game.duel; i++) {
    const seat = acting();
    const { revision } = frame(seat);
    expect(
      await submit(seat, {
        revision,
        action: { kind: "answer", option: "pass", cards: [] },
      }),
    ).toBe(true);
  }
  const answer = (seat: number) => {
    const { game, revision } = frame(seat);
    expect(game.duel).toHaveLength(2);
    const id = game.player.hand[0]?.id;
    return submit(seat, {
      revision,
      action: { kind: "answer", option: "confirm", cards: [id] },
    });
  };
  expect(await Promise.all([answer(1), answer(0)])).toEqual([true, true]);
  for (const seat of [0, 1])
    expect(
      frame(seat).events.find((e) => e.message.kind === "duel")?.message,
    ).toMatchObject({
      first: { rank: expect.any(Number) },
      second: { rank: expect.any(Number) },
    });
});

test("公开记录先过滤再编号，截断后不保留窗口外引用", () => {
  const project = publicLog();
  const character = { seat: 0, id: "珊瑚宫心海" };
  const message = { kind: "healed", character, amount: 1 } as const;
  project([
    { id: 10, message: { kind: "skillActivated", character, skill: "智谋" } },
  ]);
  const visible = project([
    { id: 11, message: { kind: "showCards", character, materials: [] } },
    { id: 12, activationId: 10, message },
    { id: 13, activationId: 11, message },
  ]);
  expect(visible.map((e) => e.id)).toEqual([1, 2, 3]);
  expect(visible.at(1)?.activationId).toBe(1);
  expect(visible.at(2)).not.toHaveProperty("activationId");
  const recent = project(
    Array.from({ length: 58 }, (_, i) => ({ id: i + 14, message })),
  );
  expect(recent).toHaveLength(60);
  expect(recent.at(0)).toEqual({ id: 2, message });
});

test("退出后旧房间的成功帧、拒绝和关闭不能改变新房间或触发保存", async () => {
  const { frame } = await duel("迪卢克", "琴", 42);
  const { matchStore, connectRoom, onCheckpoint } = createSession();
  const saved: unknown[] = [];
  const stop = onCheckpoint((snapshot) => saved.push(snapshot));
  const lifetime = new AbortController();
  const old = connectRoom(lifetime.signal);
  const data = {
    game: present(frame(0)).game,
    events: [],
    busy: false,
    decisionId: 1,
  };
  old.receive(data);
  expect(old.begin()).toBe(true);
  const late = Promise.resolve().then(() => {
    old.receive(data);
    old.receive({ ...data, error: { kind: "illegalAction" } });
    old.chat(0, "旧房间");
    old.clear();
  });
  lifetime.abort();
  old.clear();
  const next = connectRoom(new AbortController().signal);
  next.receive({ ...data, game: present(frame(1)).game, decisionId: 2 });
  expect(next.begin()).toBe(true);
  const before = matchStore.getState();
  await late;
  expect(matchStore.getState()).toBe(before);
  expect(saved).toEqual([]);
  stop();
  next.clear();
});
