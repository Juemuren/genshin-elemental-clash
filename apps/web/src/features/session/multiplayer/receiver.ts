import type { Match } from "../store";

type RoomFrame = Pick<
  Match,
  | "events"
  | "game"
  | "perspectives"
  | "decisionId"
  | "busy"
  | "error"
  | "sendChat"
  | "sendAction"
>;

interface RoomConnection {
  current: () => boolean;
  read: () => Pick<Match, "game" | "busy">;
  publish: (frame: RoomFrame | Pick<Match, "busy" | "error">) => void;
  chat: (seat: number, text: string) => void;
  clear: () => void;
}
export function roomReceiver(signal: AbortSignal, connection: RoomConnection) {
  const active = () => connection.current() && !signal.aborted;
  return {
    active,
    seat: () => (active() ? connection.read().game?.seat : undefined),
    receive(frame: RoomFrame) {
      if (active()) connection.publish(frame);
    },
    begin() {
      if (!active() || connection.read().busy) return false;
      connection.publish({ busy: true, error: undefined });
      return true;
    },
    chat(seat: number, text: string) {
      if (active()) connection.chat(seat, text);
    },
    clear() {
      if (connection.current()) connection.clear();
    },
  };
}
