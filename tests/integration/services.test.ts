import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { expect, test } from "vitest";
import { Network, type PeerLink } from "../../apps/web/application/lan/peer";
import {
  createRoom,
  negotiate,
  SignalFailure,
  Signaling,
} from "../../apps/web/application/lan/room";
import { loadSaves } from "../../apps/web/application/saves";
import { createMatch } from "../../apps/web/application/session";
import { completeLevel, readProgress } from "../../apps/web/application/story";
import {
  ControllerFailure,
  DecisionServices,
  withThinkingTime,
} from "../../apps/web/application/thinking-time";
import {
  Clock,
  currentTime,
  liveRandom,
  memoryStorage,
  nextId,
  nextSeed,
  Random,
  Storage,
  StorageFailure,
} from "../../apps/web/infrastructure/services";
import { runTask } from "../../apps/web/infrastructure/tasks";
import { decideIdle } from "../../packages/controllers";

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
  const load = (layer: Layer.Layer<Storage>) =>
    runTask(
      Effect.provide(
        loadSaves,
        Layer.mergeAll(layer, liveRandom as Layer.Layer<Random>),
      ),
    );
  const denied = Layer.succeed(Storage, {
    getItem: () => Effect.fail(new StorageFailure("read", "denied")),
    setItem: () => Effect.void,
    removeItem: () => Effect.void,
    keys: Effect.fail(new StorageFailure("read", "denied")),
  });
  expect((await load(denied)).error?.kind).toBe("readFailed");
  const key = "clash:records:auto";
  const broken = memoryStorage([[key, "broken"]]);
  const isolated = await load(
    Layer.succeed(Storage, {
      getItem: (name) => Effect.sync(() => broken.values.get(name) ?? null),
      setItem: () =>
        Effect.fail(new StorageFailure("write", new Error("full"))),
      removeItem: () => Effect.void,
      keys: Effect.sync(() => [...broken.values.keys()]),
    }),
  );
  expect(isolated.error?.kind).toBe("isolateFailed");
  expect(isolated.unreadable).toEqual([{ key, raw: "broken", auto: true }]);
  expect(broken.values.get(key)).toBe("broken");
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

test("故事进度与房间连接由可替换服务提供", async () => {
  const store = memoryStorage();
  await runTask(Effect.provide(completeLevel("1-1"), store.layer));
  expect(await runTask(Effect.provide(readProgress, store.layer))).toEqual([
    "1-1",
  ]);
  const opened: boolean[] = [];
  const link: PeerLink = {
    local: async () => "fake-offer",
    accept: async () => "",
    send: () => {},
    close: () => {},
    connect: async () => {},
    report: () => "fake",
  };
  const network = Layer.succeed(Network, {
    open: (host) =>
      Effect.sync(() => {
        opened.push(host);
        return link;
      }),
  });
  const room = await createRoom(
    false,
    () => {},
    () => {},
    Layer.mergeAll(network, liveRandom),
  );
  expect(opened).toEqual([false]);
  expect(await room.offer()).toBe("fake-offer");
  expect(room.report()).toBe("fake");
  room.close();
});

test("同步时间与随机标识也由服务层提供", () => {
  const clock = Layer.succeed(Clock, { now: () => 1234 });
  const random = Layer.succeed(Random, {
    uint32s: (count) => Array.from({ length: count }, (_, i) => i + 1),
  });
  expect(currentTime(clock)).toBe(1234);
  expect(nextSeed(random)).toBe(1);
  expect(nextId(random)).toBe("1-2-3-4");
});
