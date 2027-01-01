import { useLayoutEffect, useRef, useState } from "react";
import type { Snapshot } from "../../game/record";
import { autoSave, useSaves } from ".";

export function usePausedSaves(snapshot: () => Snapshot | undefined) {
  const active = useRef(false);
  const [saved, setSaved] = useState(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  function write(store: (current: Snapshot) => boolean) {
    if (!active.current) return "cancelled";
    const current = snapshot();
    if (!current || !store(current)) return "failed";
    return "saved";
  }
  return {
    saved,
    manual(id?: string, name?: string) {
      const result = write((current) =>
        useSaves.getState().save(current, id, name),
      );
      if (result === "saved") setSaved(true);
      return result;
    },
    saveAndExit() {
      const result = write(autoSave);
      if (result === "saved") active.current = false;
      return result;
    },
    abandon() {
      if (!active.current) return "cancelled";
      if (!useSaves.getState().remove("auto")) return "failed";
      active.current = false;
      return "removed";
    },
  };
}
