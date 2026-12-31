import { useState } from "react";
export function useLanEntry() {
  const [lan, setLan] = useState<"entry" | "host" | "guest">();
  const [lanDraft, setLanDraft] = useState(false);
  return {
    lan,
    setLan,
    lanDraft,
    setLanDraft,
    exit() {
      setLan(undefined);
      setLanDraft(false);
    },
  };
}
