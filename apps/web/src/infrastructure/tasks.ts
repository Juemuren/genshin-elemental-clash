import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Semaphore from "effect/Semaphore";

// 只有环境依赖已满足的任务能越过这条边界。
export async function runTask<A, E extends Error>(
  task: Effect.Effect<A, E>,
  signal?: AbortSignal,
): Promise<A> {
  signal?.throwIfAborted();
  const exit = await Effect.runPromiseExit(task, { signal });
  if (Exit.isSuccess(exit)) return exit.value;
  if (Cause.hasInterruptsOnly(exit.cause)) signal?.throwIfAborted();
  throw Cause.squash(exit.cause);
}

// 同步存储等无等待操作共用同一套环境依赖，避免另建运行边界。
export function runSync<A, E extends Error>(task: Effect.Effect<A, E>): A {
  const exit = Effect.runSyncExit(task);
  if (Exit.isSuccess(exit)) return exit.value;
  throw Cause.squash(exit.cause);
}

// 一个房间或回放独占一个队列。失败处理也在许可内完成，后续任务才能读取最新状态。
export function serialTasks() {
  const mutex = Semaphore.makeUnsafe(1);
  const controller = new AbortController();
  const { signal } = controller;
  return {
    close: () => controller.abort(),
    async submit(task: () => Promise<void>, failed: (cause: unknown) => void) {
      if (signal.aborted) return;
      const work = Effect.tryPromise({
        try: task,
        catch: (cause) => cause,
      }).pipe(
        Effect.catch((cause) =>
          Effect.sync(() => {
            if (!signal.aborted) failed(cause);
          }),
        ),
      );
      try {
        await runTask(mutex.withPermit(work), signal);
      } catch (error) {
        if (!signal.aborted) throw error;
      }
    },
  };
}
