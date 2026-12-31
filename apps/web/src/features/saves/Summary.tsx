import { useTranslation } from "react-i18next";
import { copy, entity } from "../../game/messages";
import type { Snapshot } from "../../game/record";

export function Summary({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useTranslation();
  const { record, state } = snapshot;
  return (
    <span>
      {record.config.mode} · {copy(t, "match.round", { round: state.round })} ·{" "}
      {state.result
        ? entity(t, "results", state.result)
        : copy(t, state.decision ? "records.response" : "records.action")}
    </span>
  );
}
export function download(raw: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([raw], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSnapshot(snapshot: Snapshot, time = Date.now()) {
  download(
    JSON.stringify(snapshot),
    `${snapshot.record.config.mode}-${time}.json`,
  );
}
