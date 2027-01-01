import type { GameEvent } from "@gec/engine/types";
import { createMatch } from "../../../game/execution/session";
import { view } from "../../../game/execution/view";
import { replay, type Snapshot } from "../../../game/record";
import { serialTasks } from "../../../shared/runtime/tasks";

export interface Playback {
  index: number;
  total: number;
  failedAt?: number;
}
type Frame = { playback: Playback } & (
  | { playback: { index: 0; total: number } }
  | {
      game: ReturnType<typeof view>;
      events: GameEvent[];
      restoredEventCount: number;
      error: undefined;
    }
  | { playback: Playback & { failedAt: number } }
);
export function createPlayer(saved: Snapshot, publish: (frame: Frame) => void) {
  let closed = false;
  let displayed = 0;
  const { record } = saved;
  const { mode, setup } = record.config;
  const total = record.commands.length;
  const match = createMatch(mode, setup);
  const change = record.commands.findIndex((c) => c.kind === "takeover");
  const command = record.commands[change];
  const claimed = command ? createMatch(mode, setup) : undefined;
  if (command) claimed?.claimSeat(command.seat);
  let frames = replay(record);
  let cursor = -1;
  let events: GameEvent[] = [];
  let revision = 0;
  const tasks = serialTasks();
  // 拖动时串行推进同一个迭代器，只有最后一次定位可以更新画面。
  function seek(index: number) {
    if (closed || !Number.isInteger(index) || index < 0 || index > total)
      return Promise.resolve();
    const request = ++revision;
    const active = () => !closed && revision === request;
    return tasks.submit(
      async () => {
        if (!active()) return;
        if (index <= cursor) {
          frames = replay(record);
          cursor = -1;
          events = [];
        }
        while (cursor < index) {
          const frame = await frames.next();
          if (frame.done) throw new Error("回放指令不完整");
          cursor++;
          events.push(...frame.value.events);
          if (!active()) return;
          if (cursor === index) {
            const game = view(
              mode,
              claimed && index > change ? claimed : match,
              frame.value.state,
            );
            displayed = index;
            publish({
              game: { ...game, offers: [], editablePiles: undefined },
              events: [...events],
              restoredEventCount: 0,
              playback: { index, total },
              error: undefined,
            });
          }
        }
      },
      () => {
        // 抛出异常的生成器已关闭，下次定位需要从开局重新执行。
        const failedAt = cursor + 1;
        frames = replay(record);
        cursor = -1;
        events = [];
        if (active())
          publish({
            playback: {
              index: displayed,
              total,
              failedAt,
            },
          });
      },
    );
  }

  return {
    kind: "replay" as const,
    start() {
      publish({ playback: { index: 0, total } });
      return seek(0);
    },
    seek,
    close() {
      closed = true;
      tasks.close();
    },
  };
}
