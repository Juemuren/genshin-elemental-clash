/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Snapshot } from "../../../application/record";
import { decodeSave, type Entry, useSaves } from "../../../application/saves";
import { Button } from "../../components/Button";
import { copy, entity } from "../../i18n";

const page = css({
  minHeight: 0,
  padding: "32px 7%",
  display: "grid",
  gridTemplateRows: "auto auto minmax(0,1fr)",
  gap: 16,
  "header,article": { display: "flex", alignItems: "center", gap: 12 },
  "h1,article div": { marginRight: "auto" },
  h1: { color: "var(--accent)", letterSpacing: 3 },
  "p,small": { color: "var(--text-muted)" },
  article: { padding: "18px 12px", borderBottom: "1px solid var(--border)" },
  "article div": { display: "grid", gap: 7 },
  "article b": { fontSize: 14, color: "var(--accent)", width: 68 },
  section: { overflowY: "auto", paddingRight: 8 },
  "[role=alert]": { color: "var(--danger)" },
});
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
function download({ snapshot, time }: Entry) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(snapshot)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${snapshot.record.config.mode}-${time}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Records({ open }: { open: (entry: Entry) => void }) {
  const { t } = useTranslation();
  const { entries, save, remove } = useSaves();
  const input = useRef<HTMLInputElement>(null);
  const [invalid, setInvalid] = useState(false);
  const [deleting, setDeleting] = useState<string>();
  async function load(file: File) {
    try {
      const snapshot = decodeSave(await file.text());
      setInvalid(false);
      save(snapshot);
    } catch {
      setInvalid(true);
    }
  }
  return (
    <section css={page}>
      <header>
        <h1>{copy(t, "records.title")}</h1>
        <input
          type="file"
          accept=".json,application/json"
          ref={input}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void load(file);
          }}
        />
        <Button type="button" onClick={() => input.current?.click()}>
          {copy(t, "records.import")}
        </Button>
      </header>
      {invalid ? (
        <p role="alert">{copy(t, "records.invalid")}</p>
      ) : (
        <p>{copy(t, "records.tip")}</p>
      )}
      <section>
        {!entries.length && <p>{copy(t, "records.empty")}</p>}
        {entries.map((entry) => {
          const { id, snapshot, time } = entry;
          const replay = !!snapshot.state.result;
          return (
            <article key={id}>
              <b>
                {copy(
                  t,
                  replay
                    ? "records.replay"
                    : id === "auto"
                      ? "records.auto"
                      : "records.manual",
                )}
              </b>
              <div>
                <Summary snapshot={snapshot} />
                <small>
                  {new Date(time).toLocaleString()} ·{" "}
                  {copy(t, "records.count", {
                    count: snapshot.record.commands.length,
                  })}
                </small>
              </div>
              <Button
                type="button"
                variant="primary"
                onClick={() => open(entry)}
              >
                {copy(t, replay ? "records.watch" : "records.open")}
              </Button>
              <Button type="button" onClick={() => download(entry)}>
                {copy(t, "records.export")}
              </Button>
              {deleting === id ? (
                <>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => {
                      remove(id);
                      setDeleting(undefined);
                    }}
                  >
                    {copy(t, "records.confirm")}
                  </Button>
                  <Button type="button" onClick={() => setDeleting(undefined)}>
                    {copy(t, "records.cancel")}
                  </Button>
                </>
              ) : (
                <Button type="button" onClick={() => setDeleting(id)}>
                  {copy(t, "records.remove")}
                </Button>
              )}
            </article>
          );
        })}
      </section>
    </section>
  );
}
