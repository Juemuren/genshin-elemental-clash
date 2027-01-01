import type { Match } from "./store";

type Transition = Pick<
  Match,
  "game" | "busy" | "paused" | "playback" | "error" | "snapshot"
>;
export function checkpoint(
  current: Transition,
  previous: Pick<Transition, "game" | "busy">,
) {
  if (
    !current.game ||
    current.busy ||
    current.paused ||
    current.playback ||
    current.error
  )
    return;
  if (!previous.busy && previous.game === current.game) return;
  return current.snapshot();
}
