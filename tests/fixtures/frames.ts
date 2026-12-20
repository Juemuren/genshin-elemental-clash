import type { Frame, State } from "../../packages/engine/types";

// 构造有待执行帧的引擎草稿。正式对局只发布已结算的快照。
export function queueFrames(state: State, ...frames: Frame[]) {
  if (state.result) throw new Error("终局不能追加帧");
  Object.assign(state, { stack: [...state.stack, ...frames] });
}
