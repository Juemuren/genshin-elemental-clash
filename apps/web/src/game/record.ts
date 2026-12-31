import type { 模式开局 } from "@gec/dsl/types/modes";
import type { MatchCommand } from "./execution/commands";
import { createExecution } from "./execution/execution";
import type { Step } from "./execution/session";
import type { BotType } from "./room";

export interface MatchConfig {
  mode: string;
  setup: 模式开局;
  bots?: Readonly<Record<number, BotType>>;
  seed: number;
}
export interface MatchRecord {
  config: MatchConfig;
  commands: readonly MatchCommand[];
}
export const snapshotVersion = 22;
export interface Snapshot extends Step {
  version: typeof snapshotVersion;
  record: MatchRecord;
}

// 第一帧为开局结算后的状态，之后每条成功指令产生一帧。回放不调度控制器。
export async function* replay({
  config,
  commands,
}: MatchRecord): AsyncGenerator<Step> {
  const match = createExecution(config.mode, config.setup);
  let step = await match.engine.start(config.seed);
  yield step;
  for (const command of commands) {
    if (command.kind === "takeover") {
      match.engine.takeover(step.state, command.seat);
      yield { state: step.state, events: [] };
      continue;
    }
    const result =
      command.kind === "action"
        ? await match.act(step.state, command.seat, command.action)
        : match.movePileCard(step.state, command);
    if (!result.ok) throw new Error("无法重放对局指令");
    step = { state: result.state, events: result.events };
    yield step;
  }
}
