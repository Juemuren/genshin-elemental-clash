import { expect, test } from "vitest";
import { duel } from "../../../src/application/lan/duel";
import { shareSignal } from "../../../src/application/lan/peer";

test("单挑按决策座位校验，过期操作不改变局面", async () => {
  const { frame, submit } = await duel("迪卢克", "琴", 42);
  const draw = { revision: 0, action: { kind: "draw", count: 0 } };
  const initial = frame(1);
  expect(initial.game.offers).toEqual([]);
  expect(initial.game.fighters[0].fighter).not.toHaveProperty("hand");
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
      expect(next.game.fighters[seat].fighter.ap).toBe(
        game.player.fighter.ap - 1,
      );
      expect(next.game.fighters[other].fighter.piles.樱).toMatchObject([
        { id: card },
      ]);
      expect(next.events.map((e) => e.message)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "skillActivated", skill: "雷樱" }),
          expect.objectContaining({
            kind: "placedAbove",
            pile: "樱",
            face: expect.objectContaining({ id: card }),
          }),
        ]),
      );
    }
  },
);
