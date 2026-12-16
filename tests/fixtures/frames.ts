import type { Frame, State } from "../../src/engine/types";

// 构造有待执行帧的引擎草稿。正式对局只发布已结算的快照。
export function queueFrames(state: State, ...frames: Frame[]) {
  state.stack.push(...frames);
}
