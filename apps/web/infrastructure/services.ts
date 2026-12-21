import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { runSync } from "./tasks";

export type StorageOperation = "read" | "write" | "delete" | "keys";
export class StorageFailure extends Error {
  readonly _tag = "StorageFailure";
  constructor(
    readonly operation: StorageOperation,
    cause: unknown,
  ) {
    super(`存储操作失败：${operation}`, { cause });
  }
}
export interface StorageShape {
  getItem(key: string): Effect.Effect<string | null, StorageFailure>;
  setItem(key: string, value: string): Effect.Effect<void, StorageFailure>;
  removeItem(key: string): Effect.Effect<void, StorageFailure>;
  keys: Effect.Effect<string[], StorageFailure>;
}
export class Storage extends Context.Service<Storage, StorageShape>()(
  "clash/Storage",
) {}

function storage<A>(
  operation: StorageOperation,
  run: () => A,
): Effect.Effect<A, StorageFailure> {
  return Effect.try({
    try: run,
    catch: (cause) => new StorageFailure(operation, cause),
  });
}
export const browserStorage = Layer.succeed(Storage, {
  getItem: (key) => storage("read", () => localStorage.getItem(key)),
  setItem: (key, value) =>
    storage("write", () => {
      localStorage.setItem(key, value);
    }),
  removeItem: (key) =>
    storage("delete", () => {
      localStorage.removeItem(key);
    }),
  keys: storage("keys", () => Object.keys(localStorage)),
});
export function memoryStorage(
  initial: Iterable<readonly [string, string]> = [],
) {
  const values = new Map<string, string>(initial);
  const service: StorageShape = {
    getItem: (key) => Effect.sync(() => values.get(key) ?? null),
    setItem: (key, value) =>
      Effect.sync(() => {
        values.set(key, value);
      }),
    removeItem: (key) =>
      Effect.sync(() => {
        values.delete(key);
      }),
    keys: Effect.sync(() => [...values.keys()]),
  };
  return { layer: Layer.succeed(Storage, service), values };
}

export interface ClockShape {
  now(): number;
}
export class Clock extends Context.Service<Clock, ClockShape>()(
  "clash/Clock",
) {}
export const liveClockService: ClockShape = { now: () => Date.now() };
export const liveClock = Layer.succeed(Clock, liveClockService);

export interface RandomShape {
  uint32s(count: number): readonly number[];
}
export class Random extends Context.Service<Random, RandomShape>()(
  "clash/Random",
) {}
export const liveRandomService: RandomShape = {
  uint32s: (count) =>
    Array.from(crypto.getRandomValues(new Uint32Array(count))),
};
export const liveRandom = Layer.succeed(Random, liveRandomService);

export interface TimerHandle {
  cancel(): void;
}
export interface TimersShape {
  setTimeout(callback: () => void, ms: number): TimerHandle;
  setInterval(callback: () => void, ms: number): TimerHandle;
}
export class Timers extends Context.Service<Timers, TimersShape>()(
  "clash/Timers",
) {}
export const liveTimersService: TimersShape = {
  setTimeout: (callback, ms) => {
    const id = window.setTimeout(callback, ms);
    return { cancel: () => window.clearTimeout(id) };
  },
  setInterval: (callback, ms) => {
    const id = window.setInterval(callback, ms);
    return { cancel: () => window.clearInterval(id) };
  },
};
export const liveTimers = Layer.succeed(Timers, liveTimersService);

export const liveApp = Layer.mergeAll(browserStorage, liveClock, liveRandom);

export function currentTime(layer: Layer.Layer<Clock> = liveClock) {
  return runSync(
    Effect.provide(
      Effect.flatMap(Clock, (clock) => Effect.sync(() => clock.now())),
      layer,
    ),
  );
}
export function nextSeed(layer: Layer.Layer<Random> = liveRandom) {
  return runSync(
    Effect.provide(
      Effect.gen(function* () {
        const random = yield* Random;
        const [seed] = random.uint32s(1);
        if (seed === undefined) throw new Error("缺少随机种子");
        return seed;
      }),
      layer,
    ),
  );
}
export function nextId(layer: Layer.Layer<Random> = liveRandom) {
  return runSync(
    Effect.provide(
      Effect.gen(function* () {
        const random = yield* Random;
        return random.uint32s(4).join("-");
      }),
      layer,
    ),
  );
}
