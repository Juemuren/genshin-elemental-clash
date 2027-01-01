import { useBotConfirmation } from "../features/room/ConfirmBasic";
import type { Entry } from "../features/saves";
import { useSaveProtection } from "../features/saves/SaveProtection";
import { sessionActions } from "../features/session";
import { useCurrentScope } from "../shared/usePendingAction";

export function useMatchTransitions({
  scope,
  leaveScene,
  showRecords,
  showLobby,
}: {
  scope: string;
  leaveScene: () => void;
  showRecords: () => void;
  showLobby: (mode: string) => void;
}) {
  const isCurrent = useCurrentScope(scope);
  const { protect, protectEntry, auto, protection } = useSaveProtection(scope);
  const { confirmBots, confirmation } = useBotConfirmation(scope);
  function openEntry({ id, snapshot }: Entry) {
    if (!isCurrent()) return;
    if (snapshot.state.result) {
      showRecords();
      void sessionActions().watch(snapshot);
      return;
    }
    const { record } = snapshot;
    confirmBots(record.config.mode, record.config.bots ?? {}, (bots) => {
      function open() {
        showLobby(record.config.mode);
        const config =
          bots === record.config.bots || !record.config.bots
            ? record.config
            : { ...record.config, bots };
        sessionActions().restore({
          ...snapshot,
          record: { ...record, config },
        });
      }
      protectEntry(id, open);
    });
  }
  function restart() {
    if (!isCurrent()) return;
    const current = sessionActions().snapshot();
    if (!current) return;
    const { config } = current.record;
    confirmBots(config.mode, config.bots ?? {}, (bots) => {
      leaveScene();
      void sessionActions().start({ ...config, bots });
    });
  }
  function watchResult() {
    if (!isCurrent()) return;
    const current = sessionActions().snapshot();
    if (!current) return;
    leaveScene();
    showRecords();
    void sessionActions().watch(current);
  }
  return {
    openEntry,
    restart,
    watchResult,
    confirmation,
    protection,
    auto,
    protect(proceed: () => void) {
      if (isCurrent()) protect(proceed);
    },
  };
}
