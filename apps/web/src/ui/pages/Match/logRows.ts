import type { GameEvent, Seat } from "@gec/engine/types";

export function logRows(events: readonly GameEvent[], seat?: Seat) {
  const headers = new Map<number, GameEvent>();
  let active: number | undefined;
  const visible =
    seat === undefined
      ? events
      : events.filter((event) => event.seats?.includes(seat));
  return visible.map((event) => {
    const { id, activationId, message } = event;
    if (message.kind === "skillActivated") {
      headers.set(id, event);
      active = id;
      return { id, event, heading: true };
    }
    const parent =
      activationId === undefined ? undefined : headers.get(activationId);
    const continued = parent && active !== activationId ? parent : undefined;
    active = parent?.id;
    const source = parent?.message;
    const compact =
      source?.kind === "skillActivated" &&
      "character" in message &&
      message.character.seat === source.character.seat &&
      message.character.id === source.character.id &&
      (!("skill" in message) || message.skill === source.skill);
    return { id, event, child: !!parent, continued, compact };
  });
}
