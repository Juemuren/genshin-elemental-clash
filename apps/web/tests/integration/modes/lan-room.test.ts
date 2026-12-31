import { characterInfo } from "@gec/content/characters";
import { deputiesFor } from "@gec/content/mode-setup";
import { modeTemplates } from "@gec/data/modes";
import { fighterAt, requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import {
  createTable,
  type Operation,
} from "../../../src/features/session/multiplayer/table";

function room(seed = 2 ** 31) {
  const table = createTable(async () => seed);
  const view = table.snapshot;
  function send(
    id: number,
    op: Operation,
    { version, phase, round } = view(id),
  ) {
    return table.submit(id, { version, phase, round, op });
  }
  function pick(id: number, s = view(id)) {
    const seat = s.draft?.findIndex((d) => d.owner === id && d.active) ?? -1;
    return send(
      id,
      { kind: "pick", seat, name: s.draft?.[seat]?.choices[0] ?? "" },
      s,
    );
  }
  return { ...table, view, send, pick };
}
test.each([0, 1])(
  "单挑玩家 %i 先确认，同阶段提交独立且只开局一次",
  async (first) => {
    const { join, view, send, pick } = room();
    join(1);
    expect(await send(1, { kind: "start" })).toBe(false);
    const stale = view(0);
    await send(0, { kind: "move", to: 1 });
    expect(await send(0, { kind: "start" })).toBe(false);
    expect(await send(1, { kind: "reply", from: 0, accept: true })).toBe(true);
    expect(view(0).seats[1]?.player).toBe(0);
    expect(await send(0, { kind: "start" }, stale)).toBe(false);
    await send(0, { kind: "start" });
    const other = view(1 - first);
    expect(other.owners).toEqual([1, 0]);
    expect(await pick(first)).toBe(true);
    expect(await pick(first)).toBe(false);
    expect(
      view(1 - first).draft?.find((d) => d.confirmed)?.character,
    ).toBeUndefined();
    expect(await pick(1 - first, other)).toBe(true);
    expect(await pick(1 - first, other)).toBe(false);
    expect(requireAt(view(0).frames, 0, "联机视图").revision).toBe(0);
  },
);
test.each([2, 3, 4])("弑神 %i 人顺序与控制权", async (count) => {
  const { join, view, send, pick } = room();
  await send(0, { kind: "configure", mode: "弑神模式", count });
  for (let i = 1; i < count; i++) join(i);
  await send(0, { kind: "start" });
  expect(view(1).draft?.flatMap((d) => d.choices)).toEqual([]);
  await pick(0);
  const old = view(1);
  for (const [i, id] of [
    1,
    count === 2 ? 1 : 2,
    count === 4 ? 3 : 1,
  ].entries()) {
    const pool = view(0).draft?.[i + 1]?.choices ?? [];
    expect(pool).toHaveLength(9 - i);
    if (!pool[0]) throw new Error("缺少选角候选");
    expect(await send(id, { kind: "pick", seat: i + 2, name: pool[0] })).toBe(
      false,
    );
    expect(await pick(id)).toBe(true);
    expect(await pick(1, old)).toBe(false);
    if (i < 2) expect(view(0).draft?.[i + 2]?.choices).not.toContain(pool[0]);
  }
  const frames = view(1).frames;
  let expected: number[];
  if (count === 2) {
    expected = [1, 2, 3];
  } else if (count === 3) {
    expected = [1, 3];
  } else {
    expected = [1];
  }
  expect(frames.map((f) => f.game.seat)).toEqual(expected);
  const general = fighterAt(requireAt(frames, 0, "联机视图").game.fighters, 2);
  expect(general.hp).toBe(characterInfo(general.character ?? "").hp + 1);
});
test.each([3, 4, 5, 6, 7, 8])("身份 %i 人保密和开局", async (count) => {
  const { join, view, send, pick, leave } = room();
  await send(0, { kind: "configure", mode: "身份模式", count });
  for (let i = 1; i < count; i++) join(i);
  await send(0, { kind: "start" });
  const ids = Array.from(
    { length: count },
    (_, i) => (i + Math.floor(count / 2)) % count,
  );
  const [lord, ...others] = ids;
  if (lord === undefined || others[0] === undefined)
    throw new Error("身份模式至少需要两名玩家");
  expect(view(0).owners).toEqual(ids);
  const roles = ids.map((id, i) => view(id).draft?.[i]?.role);
  const division = modeTemplates.get("身份模式")?.阵营.划分;
  if (!division || !("身份表" in division)) throw Error();
  const distribution = division.身份表[count];
  if (!distribution) throw new Error("缺少身份表");
  for (const [role, n] of Object.entries(distribution))
    expect(roles.filter((r) => r === role)).toHaveLength(n);
  expect(view(lord).draft?.[0]?.choices).toHaveLength(8);
  expect(view(others[0]).draft?.flatMap((d) => d.choices)).toHaveLength(0);
  await pick(lord);
  const snapshots = others.map((id) => view(id));
  for (const [i, s] of snapshots.entries()) {
    expect(s.draft?.flatMap((d) => d.choices)).toHaveLength(5);
    expect(s.draft?.filter((d) => d.role)).toHaveLength(2);
    expect(await pick(requireAt(others, i, "选角玩家"), s)).toBe(true);
  }
  for (const id of ids) {
    const { game } = requireAt(view(id).frames, 0, "联机视图");
    expect(game.turn).toBe(0);
    expect(game.fighters.filter((f) => f.role)).toHaveLength(
      id === lord ? 1 : 2,
    );
    expect(game.player.hand).toHaveLength(4);
    for (const [i, f] of game.fighters.entries()) {
      expect(f.handCount).toBe(4);
      expect(f.hp).toBe(
        characterInfo(f.character ?? "").hp + Number(i === 0 && count >= 5),
      );
      expect(f.fighter.hp).toBe(f.hp);
      expect(f.fighter.ap).toBe(f.ap);
      expect(f.fighter.sp).toBe(0);
      expect(f.fighter).not.toHaveProperty("hand");
    }
  }
  leave(1);
  expect(view(0).paused).toBe(true);
  expect(await send(0, { kind: "return" })).toBe(true);
  join(9);
  await send(0, { kind: "start" });
  expect(await pick(others[0], requireAt(snapshots, 0, "旧视图"))).toBe(false);
});

test("并发换座、空座和配置变动只保留有效申请", async () => {
  const { join, leave, send, view } = room();
  const config = { kind: "configure", mode: "弑神模式", count: 4 } as const;
  await send(0, config);
  join(1);
  join(2);
  expect(await send(1, config)).toBe(false);
  expect(await send(0, { ...config, count: 2 })).toBe(false);
  const old = view(2);
  await send(1, { kind: "move", to: 0 });
  expect(await send(2, { kind: "move", to: 0 }, old)).toBe(false);
  await send(2, { kind: "move", to: 0 });
  await send(0, { kind: "reply", from: 1, accept: true });
  expect(view(0).swaps).toHaveLength(0);
  expect(await send(1, { kind: "reply", from: 2, accept: true })).toBe(false);
  await send(0, { kind: "move", to: 2 });
  await send(2, { kind: "move", to: 3 });
  expect(view(0).swaps).toHaveLength(0);
  await send(2, { kind: "move", to: 1 });
  await send(0, { ...config, mode: "身份模式", count: 3 });
  expect(view(0).seats.map((s) => s.player)).toEqual([1, 0, 2]);
  expect(view(0).swaps).toHaveLength(0);
  leave(1);
  expect(view(0).seats[0]?.player).toBeNull();
  expect(await send(0, { kind: "start" })).toBe(false);
});
test("一人控制三个角色只可操作当前决策座位，暂停时禁止提交", async () => {
  const { join, send, pick, view, leave } = room();
  await send(0, { kind: "configure", mode: "弑神模式", count: 2 });
  join(1);
  await send(0, { kind: "start" });
  for (const id of [0, 1, 1, 1]) await pick(id);
  const draw = {
    kind: "play",
    seat: 0,
    input: { revision: 0, action: { kind: "draw", count: 0 } },
  } as const;
  expect(await send(1, draw)).toBe(false);
  expect(await send(0, draw)).toBe(true);
  expect(
    await send(0, {
      kind: "play",
      seat: 0,
      input: { revision: 1, action: { kind: "end" } },
    }),
  ).toBe(true);
  for (let i = 0; view(0).acting === 0 && i < 5; i++) {
    const { revision, game } = requireAt(view(0).frames, 0, "联机视图");
    const pass = game.offers.find(
      (o) => o.action.kind === "answer" && o.action.option === "pass",
    );
    if (!pass) throw Error("Missing pass");
    await send(0, {
      kind: "play",
      seat: 0,
      input: { revision, action: pass.action },
    });
  }
  const { revision, game } = requireAt(view(1).frames, 0, "联机视图");
  const next = {
    ...draw,
    seat: 1,
    input: { action: requireAt(game.offers, 0, "联机操作").action, revision },
  };
  expect(await send(1, { ...next, seat: 2 })).toBe(false);
  expect(await send(1, next)).toBe(true);
  leave(1);
  expect(view(0).paused).toBe(true);
  expect(await send(1, next)).toBe(false);
});

test("只有房主能改随机座位，开局前不改座次，取消旧申请", async () => {
  const { join, view, send } = room(0);
  join(1);
  const random = { kind: "seating", random: true } as const;
  expect(await send(1, random)).toBe(false);
  await send(1, { kind: "move", to: 0 });
  expect(await send(0, random)).toBe(true);
  expect(view(1).randomSeats).toBe(true);
  expect(view(0).swaps).toEqual([]);
  expect(await send(1, { kind: "move", to: 0 })).toBe(false);
  const seats = view(0).seats;
  await send(0, { kind: "start" });
  expect(view(0).owners).toEqual([1, 0]);
  expect(view(0).seats).toEqual(seats);
  expect(await send(0, { kind: "seating", random: false })).toBe(false);
});
test("弑神随机分配整组控制位", async () => {
  const { join, view, send } = room(0);
  await send(0, { kind: "configure", mode: "弑神模式", count: 3 });
  join(1);
  join(2);
  await send(0, { kind: "seating", random: true });
  await send(0, { kind: "start" });
  const owners = view(0).owners;
  expect(owners?.[1]).toBe(owners?.[3]);
  expect(new Set(owners).size).toBe(3);
  expect(owners?.[0]).not.toBe(0);
});
test.each([false, true])(
  "国战双将私选、越权与暗置，随机座位 %s",
  async (random) => {
    const { join, view, send } = room(0);
    await send(0, { kind: "configure", mode: "国战模式", count: 4 });
    for (let i = 1; i < 4; i++) join(i);
    await send(0, { kind: "seating", random });
    await send(0, { kind: "start" });
    const owners = view(0).owners ?? [];
    expect(owners).toHaveLength(4);
    expect(owners[0] === 0).toBe(!random);
    for (const [seat, id] of owners.entries()) {
      const draft = view(id).draft ?? [];
      const choices = draft.flatMap((d) => d.choices);
      expect(choices).toHaveLength(5);
      expect(draft.filter((d) => d.character)).toHaveLength(0);
      const name = choices.find((n) => deputiesFor(n, choices).length) ?? "";
      const op = { kind: "pick", seat, name } as const;
      expect(await send(id, op)).toBe(false);
      expect(await send(id, { ...op, deputy: name })).toBe(false);
      const deputy = deputiesFor(name, choices)[0];
      expect(await send(id, { ...op, deputy })).toBe(true);
    }
    for (const [seat, id] of owners.entries()) {
      const { game } = requireAt(view(id).frames, 0, "联机视图");
      expect(game.seat).toBe(seat);
      expect(game.turn).toBe(0);
      expect(game.player.deputy).toBeTruthy();
      expect(game.fighters.filter((f) => f.character || f.deputy)).toHaveLength(
        1,
      );
    }
  },
);
