import { css } from "@emotion/react";
import { Download, Pencil, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Snapshot } from "../../../application/record";
import { decodeSave, type Entry, useSaves } from "../../../application/saves";
import { Button, ButtonIcon, IconButton } from "../../components/Button";
import { Choice } from "../../components/Choice";
import { copy, entity } from "../../i18n";
import { choiceField } from "../../styles/choiceField";
import { radius, spacing } from "../../styles/tokens";

const categoryLabels = {
  all: "records.all",
  auto: "records.auto",
  manual: "records.manual",
  replay: "records.replay",
  unreadable: "records.unreadable",
} as const;

const page = css({
  minHeight: 0,
  padding: "32px 7%",
  display: "grid",
  gridTemplateRows: "auto auto minmax(0,1fr)",
  gap: 16,
  "header,article,nav": {
    display: "flex",
    alignItems: "center",
    gap: spacing.md,
  },
  header: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: spacing.xs,
  },
  h1: { margin: 0, fontSize: 32, color: "var(--accent)", letterSpacing: 3 },
  "p,small": { color: "var(--text-muted)" },
  article: { padding: "18px 12px", borderBottom: "1px solid var(--border)" },
  "article div": { marginRight: "auto", display: "grid", gap: 7, minWidth: 0 },
  "article strong": {
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  "button:where(:not([data-icon-button])), input": {
    fontSize: 14,
    padding: "8px 12px",
    whiteSpace: "nowrap",
  },
  ...choiceField(
    {
      backgroundColor: "var(--inset)",
      color: "var(--text)",
      border: "1px solid var(--border)",
      borderRadius: radius.lg,
    },
    "input",
  ),
  "nav > div": {
    marginLeft: "auto",
    display: "flex",
    alignItems: "center",
    gap: spacing.md,
  },
  "nav button[aria-pressed]": {
    background: "transparent",
    borderColor: "transparent",
    color: "var(--text-muted)",
  },
  "nav button[aria-pressed=true]": {
    background: "var(--selection)",
    color: "var(--accent)",
  },
  "article form": { display: "flex", gap: spacing.sm, alignItems: "center" },
  "article input": { width: 180 },
  "article b": { fontSize: 14, color: "var(--accent)", width: 68 },
  section: { overflowY: "auto", paddingRight: spacing.sm },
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
function download(raw: string, filename: string) {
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
const clearAll = Symbol("clearAll");
const filters = ["all", "auto", "manual", "replay", "unreadable"] as const;
function category(entry: Entry) {
  if (entry.snapshot.state.result) {
    return "replay";
  }
  if (entry.id === "auto") {
    return "auto";
  }
  return "manual";
}
export function Records({
  open,
  initialFilter,
}: {
  open: (entry: Entry) => void;
  initialFilter: "all" | "unreadable";
}) {
  const { t, i18n } = useTranslation();
  const { entries, unreadable, save, remove, rename, discardUnreadable } =
    useSaves();
  const input = useRef<HTMLInputElement>(null);
  const [invalid, setInvalid] = useState(false);
  const [deleting, setDeleting] = useState<string | typeof clearAll>();
  const [editing, setEditing] = useState<string>();
  const [name, setName] = useState("");
  const [filter, select] = useState<(typeof filters)[number]>(initialFilter);
  const [oldest, setOldest] = useState(false);
  const visible = entries.filter(
    (entry) => filter === "all" || category(entry) === filter,
  );
  if (oldest) visible.reverse();
  const damaged = filter === "unreadable" ? unreadable : [];
  async function load(file: File) {
    try {
      const snapshot = await decodeSave(await file.text());
      setInvalid(false);
      if (save(snapshot)) {
        setDeleting(undefined);
        select("all");
        setOldest(false);
      }
    } catch {
      setInvalid(true);
    }
  }
  async function recover(key: string, raw: string) {
    try {
      const item = JSON.parse(raw);
      const snapshot = await decodeSave(JSON.stringify(item.snapshot));
      setInvalid(false);
      if (
        !save(
          snapshot,
          undefined,
          typeof item.name === "string" ? item.name : undefined,
        )
      )
        return;
      setDeleting(undefined);
      discardUnreadable(key);
      select(snapshot.state.result ? "replay" : "manual");
      setOldest(false);
    } catch {
      setInvalid(true);
    }
  }
  function deletion(key: string | typeof clearAll, discard: () => boolean) {
    if (deleting === key) {
      return (
        <>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              if (discard()) setDeleting(undefined);
            }}
          >
            {copy(
              t,
              key === clearAll ? "records.confirmClear" : "records.confirm",
            )}
          </Button>
          <Button type="button" onClick={() => setDeleting(undefined)}>
            {copy(t, "common.cancel")}
          </Button>
        </>
      );
    }
    if (key === clearAll) {
      return (
        <Button
          type="button"
          variant="danger"
          onClick={() => setDeleting(clearAll)}
        >
          <ButtonIcon icon={Trash2} />
          {copy(t, "records.clearUnreadable")}
        </Button>
      );
    }
    return (
      <IconButton
        icon={Trash2}
        label={copy(t, "records.remove")}
        onClick={() => {
          setEditing(undefined);
          setDeleting(key);
        }}
      />
    );
  }
  return (
    <section data-hint-area="" css={page}>
      <header>
        <h1>{copy(t, "records.title")}</h1>
        {invalid ? (
          <p role="alert">{copy(t, "records.invalid")}</p>
        ) : (
          <small>{copy(t, "records.tip")}</small>
        )}
      </header>
      <nav data-region="filters" aria-label={copy(t, "records.filter")}>
        {filters.map((key) =>
          key !== "unreadable" || unreadable.length > 0 ? (
            <Button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => {
                select(key);
                setEditing(undefined);
                setDeleting(undefined);
              }}
            >
              {copy(t, categoryLabels[key])}
              {key === "unreadable" && ` (${unreadable.length})`}
            </Button>
          ) : null,
        )}
        <div>
          {filter === "unreadable" ? (
            deletion(clearAll, () => {
              if (!damaged.every(({ key }) => discardUnreadable(key)))
                return false;
              select("all");
              return true;
            })
          ) : (
            <Choice
              label={copy(t, "records.sort")}
              value={oldest ? "oldest" : "latest"}
              options={[
                ["latest", copy(t, "records.latest")],
                ["oldest", copy(t, "records.oldest")],
              ]}
              onChange={(key) => setOldest(key === "oldest")}
            />
          )}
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
            <ButtonIcon icon={Upload} />
            {copy(t, "records.import")}
          </Button>
        </div>
      </nav>
      <section>
        {!visible.length && !damaged.length && (
          <p>{copy(t, "records.empty")}</p>
        )}
        {damaged.map(({ key, raw, auto }, i) => (
          <article data-region={key} key={key}>
            <b>{copy(t, auto ? "records.auto" : "records.unreadable")}</b>
            <div>
              {copy(t, "records.unavailable")} ·{" "}
              {Math.ceil(new Blob([raw]).size / 1024)} KB
            </div>
            <Button type="button" onClick={() => void recover(key, raw)}>
              {copy(t, "records.recover")}
            </Button>
            <Button
              type="button"
              onClick={() => download(raw, `record-${i + 1}.json`)}
            >
              <ButtonIcon icon={Download} />
              {copy(t, "records.export")}
            </Button>
            {deletion(key, () => {
              if (!discardUnreadable(key)) return false;
              if (unreadable.length === 1) select("all");
              return true;
            })}
          </article>
        ))}
        {visible.map((entry) => {
          const { id, snapshot, time } = entry;
          const kind = category(entry);
          return (
            <article data-region={id} key={id}>
              <b>{copy(t, categoryLabels[kind])}</b>
              <div>
                {entry.name && <strong title={entry.name}>{entry.name}</strong>}
                <Summary snapshot={snapshot} />
                <small>
                  {new Date(time).toLocaleString(i18n.language, {
                    hour12: false,
                  })}{" "}
                  ·{" "}
                  {copy(t, "records.count", {
                    count: snapshot.record.commands.length,
                  })}
                </small>
              </div>
              {editing === id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (rename(id, name)) setEditing(undefined);
                  }}
                >
                  <input
                    aria-label={copy(t, "records.name")}
                    placeholder={copy(t, "records.name")}
                    value={name}
                    maxLength={32}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <Button type="submit" variant="primary">
                    {copy(t, "records.confirmName")}
                  </Button>
                  <Button type="button" onClick={() => setEditing(undefined)}>
                    {copy(t, "common.cancel")}
                  </Button>
                </form>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => open(entry)}
                  >
                    {copy(
                      t,
                      kind === "replay" ? "records.watch" : "records.open",
                    )}
                  </Button>
                  {kind === "manual" && (
                    <IconButton
                      icon={Pencil}
                      label={copy(t, "records.rename")}
                      onClick={() => {
                        setDeleting(undefined);
                        setName(entry.name ?? "");
                        setEditing(id);
                      }}
                    />
                  )}
                  <Button
                    type="button"
                    onClick={() => downloadSnapshot(snapshot, time)}
                  >
                    <ButtonIcon icon={Download} />
                    {copy(t, "records.export")}
                  </Button>
                  {deletion(id, () => remove(id))}
                </>
              )}
            </article>
          );
        })}
      </section>
    </section>
  );
}
