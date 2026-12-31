import { lobbyModes } from "@gec/data/modes";
import { useState } from "react";
import type { RoomDraft } from "../../game/room";
export function useRoomDraft() {
  const [mode, selectMode] = useState<string>(lobbyModes[0]);
  const [draft, setDraft] = useState<RoomDraft>();

  return {
    mode,
    selectMode,
    draft,
    enter: setDraft,
    clear: () => setDraft(undefined),
  };
}
