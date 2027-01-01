import { useState } from "react";
import type { Game } from "../../../game/perspective";
import { usePendingAction } from "../../../shared/usePendingAction";

export function useLanEntry(game: Game | undefined) {
  const [lan, setLan] = useState<"entry" | "host" | "guest">();
  const [draft, setLanDraft] = useState(false);
  const [menu, show] = useState(false);
  const { pending, request, confirm, cancel } = usePendingAction(lan);
  const playing = game && !game.result;
  function exit() {
    show(false);
    setLan(undefined);
    setLanDraft(false);
  }
  function requestExit() {
    if (draft || playing) request(exit);
    else exit();
  }
  function openMenu() {
    if (playing) show(true);
    else requestExit();
  }
  return {
    lan,
    setLan,
    setLanDraft,
    requestExit,
    openMenu,
    menu:
      lan && (menu || pending)
        ? {
            confirm: pending,
            requestLeave: requestExit,
            resume: () => {
              cancel();
              show(false);
            },
            leave: () => confirm(),
          }
        : undefined,
  };
}
