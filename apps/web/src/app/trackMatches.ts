import { initializeSaves, saveCheckpoint } from "../features/saves";
import { onCheckpoint } from "../features/session";
export async function trackMatches(signal?: AbortSignal) {
  await initializeSaves(signal);
  if (signal?.aborted) return () => {};
  return onCheckpoint(saveCheckpoint);
}
