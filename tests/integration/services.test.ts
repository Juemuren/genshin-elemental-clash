import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { expect, test } from "vitest";
import {
  negotiate,
  SignalFailure,
  Signaling,
} from "../../src/application/lan/room";
import { loadSaves, SaveStorage } from "../../src/application/saves";
import { createMatch } from "../../src/application/session";
import { decideIdle } from "../../src/controllers";
import {
  ControllerFailure,
  DecisionServices,
  withThinkingTime,
} from "../../src/controllers/ai/thinking-time";
import { runTask } from "../../src/infrastructure/tasks";

test("替换控制器与计时服务，服务失败后同一种子仍能重开", async () => {
  const waits: number[] = [];
  let rejected = true;
  const services = Layer.succeed(DecisionServices, {
    decide: (_, request) =>
      rejected
        ? Effect.fail(new ControllerFailure("offline"))
        : Effect.succeed(decideIdle(request)),
    wait: (ms) =>
      Effect.sync(() => {
        waits.push(ms);
      }),
  });
  const match = createMatch(
    "单挑模式",
    {
      座位: [
        { character: "琴", local: false },
        { character: "迪卢克", local: true },
      ],
    },
    {
      0: withThinkingTime(
        () => {
          throw new Error("真实服务不应运行");
        },
        1000,
        1500,
      ),
    },
    services,
  );
  await expect(match.start(42)).rejects.toBeInstanceOf(ControllerFailure);
  rejected = false;
  expect((await match.start(42)).state.turn).toBe(1);
  expect(waits).toContain(1500);
});

test("存储不可用与损坏记录隔离失败分别报告", async () => {
  const load = (
    open: () => Pick<Storage, "getItem" | "setItem" | "removeItem">,
  ) => runTask(Effect.provide(loadSaves, Layer.succeed(SaveStorage, open)));
  expect(
    (
      await load(() => {
        throw new Error("denied");
      })
    ).error?.kind,
  ).toBe("readFailed");
  const key = "clash:records:auto";
  const result = await load(() => ({
    [key]: "broken",
    getItem: (k) => (k === key ? "broken" : null),
    setItem: () => {
      throw new Error("full");
    },
    removeItem: () => {
      throw new Error("unexpected");
    },
  }));
  expect(result.error?.kind).toBe("isolateFailed");
  expect(result.unreadable).toEqual([{ key, raw: "broken", auto: true }]);
});

test("联机协商区分服务拒绝和房间关闭，迟到的应答不能覆盖取消", async () => {
  let answer!: (code: string) => void;
  let ready!: () => void;
  const started = new Promise<void>((resolve) => {
    ready = resolve;
  });
  const service = Layer.succeed(Signaling, {
    local: async () => {
      throw new Error("ICE");
    },
    accept: () =>
      new Promise<string>((resolve) => {
        answer = resolve;
        ready();
      }),
  });
  await expect(
    runTask(Effect.provide(negotiate(), service)),
  ).rejects.toBeInstanceOf(SignalFailure);
  const room = new AbortController();
  const pending = runTask(
    Effect.provide(negotiate("offer"), service),
    room.signal,
  );
  await started;
  room.abort();
  answer("late");
  await expect(pending).rejects.toBe(room.signal.reason);
});
