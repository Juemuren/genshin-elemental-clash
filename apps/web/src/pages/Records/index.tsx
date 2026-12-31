import { css } from "@emotion/react";
import { Download, Pencil, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { decodeSave, type Entry, useSaves } from "../../features/saves/index";
import {
  download,
  downloadSnapshot,
  Summary,
} from "../../features/saves/Summary";
import { text } from "../../shared/i18n/translator";
import { choiceField } from "../../shared/styles/choiceField";
import { radius, spacing } from "../../shared/styles/tokens";
import { Button, ButtonIcon, IconButton } from "../../shared/ui/Button";
import { Choice } from "../../shared/ui/Choice";

const categoryLabels = {
  all: "history.filter.all.option",
  auto: "history.save.auto.name",
  manual: "history.save.manual.name",
  replay: "history.replay.name",
  unreadable: "history.isolation.name",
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
            {text(
              t,
              key === clearAll
                ? "history.clear.confirm.action"
                : "history.record.delete.confirm.action",
            )}
          </Button>
          <Button type="button" onClick={() => setDeleting(undefined)}>
            {text(t, "shared.cancel.action")}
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
          {text(t, "history.isolation.clear.action")}
        </Button>
      );
    }
    return (
      <IconButton
        icon={Trash2}
        label={text(t, "history.record.delete.action")}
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
        <h1>{text(t, "history.title")}</h1>
        {invalid ? (
          <p role="alert">{text(t, "history.record.import.error")}</p>
        ) : (
          <small>{text(t, "history.storage.hint")}</small>
        )}
      </header>
      <nav data-region="filters" aria-label={text(t, "history.filter.label")}>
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
              {text(t, categoryLabels[key])}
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
              label={text(t, "history.sort.label")}
              value={oldest ? "oldest" : "latest"}
              options={[
                ["latest", text(t, "history.sort.latest.option")],
                ["oldest", text(t, "history.sort.oldest.option")],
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
            {text(t, "history.record.import.action")}
          </Button>
        </div>
      </nav>
      <section>
        {!visible.length && !damaged.length && (
          <p>{text(t, "history.empty.status")}</p>
        )}
        {damaged.map(({ key, raw, auto }, i) => (
          <article data-region={key} key={key}>
            <b>
              {text(
                t,
                auto ? "history.save.auto.name" : "history.isolation.name",
              )}
            </b>
            <div>
              {text(t, "history.record.read.error", {
                size: Math.ceil(new Blob([raw]).size / 1024),
              })}
            </div>
            <Button type="button" onClick={() => void recover(key, raw)}>
              {text(t, "history.isolation.recover.action")}
            </Button>
            <Button
              type="button"
              onClick={() => download(raw, `record-${i + 1}.json`)}
            >
              <ButtonIcon icon={Download} />
              {text(t, "history.record.export.action")}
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
              <b>{text(t, categoryLabels[kind])}</b>
              <div>
                {entry.name && <strong title={entry.name}>{entry.name}</strong>}
                <Summary snapshot={snapshot} />
                <small>
                  {new Date(time).toLocaleString(i18n.language, {
                    hour12: false,
                  })}{" "}
                  ·{" "}
                  {text(t, "history.record.steps.label", {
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
                    aria-label={text(t, "history.save.name.label")}
                    placeholder={text(t, "history.save.name.label")}
                    value={name}
                    maxLength={32}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <Button type="submit" variant="primary">
                    {text(t, "history.record.rename.action")}
                  </Button>
                  <Button type="button" onClick={() => setEditing(undefined)}>
                    {text(t, "shared.cancel.action")}
                  </Button>
                </form>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => open(entry)}
                  >
                    {text(
                      t,
                      kind === "replay"
                        ? "history.replay.watch.action"
                        : "history.save.load.action",
                    )}
                  </Button>
                  {kind === "manual" && (
                    <IconButton
                      icon={Pencil}
                      label={text(t, "history.record.rename.open.action")}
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
                    {text(t, "history.record.export.action")}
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
