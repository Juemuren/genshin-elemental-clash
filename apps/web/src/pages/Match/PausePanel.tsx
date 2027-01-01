import { css } from "@emotion/react";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSaves } from "../../features/saves/index";
import { usePausedSaves } from "../../features/saves/usePausedSaves";
import type { Snapshot } from "../../game/record";
import { text } from "../../shared/i18n/translator";
import { choiceField } from "../../shared/styles/choiceField";
import { scrollBody, stageZoom } from "../../shared/styles/mixins";
import {
  radius,
  shadow,
  spacing,
  typography,
} from "../../shared/styles/tokens";
import { Button } from "../../shared/ui/Button";
import { Choice } from "../../shared/ui/Choice";
import { StatisticsButton } from "./Statistics";

const overlay = css({
  position: "absolute",
  inset: 0,
  zIndex: 9,
  display: "grid",
  placeItems: "center",
  background: "var(--shadow-strong)",
  backdropFilter: "blur(4px)",
});
const panel = css({
  // 暂停面板在舞台内，按屏幕尺寸排版后才能看清和点中按钮。
  zoom: stageZoom,
  position: "relative",
  width: 416,
  maxWidth: "100%",
  maxHeight: "100%",
  overflow: "hidden",
  padding: "30px 32px 24px",
  background: "linear-gradient(155deg,var(--panel),var(--canvas) 72%)",
  color: "var(--text)",
  border: "1px solid var(--hud-border)",
  borderRadius: 18,
  boxShadow: shadow.floating,
  display: "grid",
  gap: spacing.md,
  h2: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    color: "var(--accent)",
    letterSpacing: 3,
    fontSize: 24,
    "&::before,&::after": {
      content: '""',
      width: 66,
      height: 1,
      background: "linear-gradient(to right,transparent,var(--selection-glow))",
    },
    "&::after": { transform: "rotate(180deg)" },
  },
  p: {
    textAlign: "center",
    fontSize: typography.size.compact,
    margin: "-6px 0 10px",
    letterSpacing: 1,
  },
  "@media (pointer: coarse)": {
    padding: "12px 20px",
    gap: 6,
    h2: { fontSize: 20, "&::before,&::after": { width: 34 } },
    p: { margin: "-4px 0 4px" },
    "form button, footer button": { minHeight: 44 },
    footer: { paddingTop: 6, marginTop: 0 },
  },
  button: { position: "relative" },
  "> div > button": {
    padding: "12px 16px",
    borderRadius: radius["2xl"],
    fontWeight: typography.weight.medium,
  },
  "> div > button:not(:disabled):hover": { background: "var(--panel-raised)" },
  "> div > button:first-of-type": {
    background: "var(--accent)",
    letterSpacing: 2,
    "&:hover": { background: "var(--accent-hover)" },
  },
  form: {
    display: "grid",
    gridTemplateColumns: "minmax(0,1fr)",
    gap: spacing.md,
    paddingTop: 6,
    ...choiceField(
      {
        width: "100%",
        padding: spacing.md,
        backgroundColor: "var(--inset)",
        border: "1px solid var(--border)",
        borderRadius: radius.lg,
        color: "var(--text)",
        font: "inherit",
      },
      "input",
    ),
    div: { display: "grid", gap: spacing.md, gridTemplateColumns: "1fr 1fr" },
  },
  footer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 18,
    marginTop: spacing.sm,
    borderTop: "1px solid var(--hud-border)",
    fontSize: typography.size.compact,
    color: "var(--text-muted)",
    button: { padding: "8px 16px", "&:has(kbd)": { paddingRight: 72 } },
  },
});
export function PausePanel({
  mode,
  round,
  snapshot,
  resume,
  onSavedExit,
  onAbandon,
}: {
  mode: string;
  round: number;
  snapshot: () => Snapshot | undefined;
  resume: () => void;
  onSavedExit: () => void;
  onAbandon: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { saved, manual, saveAndExit, abandon } = usePausedSaves(snapshot);
  const entries = useSaves((s) => s.entries).filter(
    (e) => e.id !== "auto" && !e.snapshot.state.result,
  );
  const [editing, setEditing] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const title = useId();
  const warning = useId();
  const primary = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) field.current?.focus();
    else primary.current?.focus();
  }, [editing]);
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (
        event.target instanceof Element &&
        event.target.closest("dialog:modal")
      )
        return;
      if (editing) setEditing(false);
      else resume();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [editing, resume]);
  return (
    <div css={overlay}>
      <dialog open css={panel} aria-modal="true" aria-labelledby={title}>
        <div css={[scrollBody, { display: "grid", gap: "inherit" }]}>
          <h2 id={title}>
            {editing
              ? text(t, "history.save.manual.title")
              : text(t, "match.pause.status")}
          </h2>
          <p>
            {mode} · {text(t, "match.round.label", { round })}
            {!editing && (
              <span data-menu-hints="" css={{ marginLeft: spacing.md }} />
            )}
          </p>
          {editing ? (
            <form
              data-hint-area=""
              onSubmit={(e) => {
                e.preventDefault();
                if (manual(id || undefined, name) === "saved")
                  setEditing(false);
              }}
            >
              {entries.length > 0 && (
                <Choice
                  label={text(t, "history.save.location.label")}
                  value={id}
                  options={[
                    ["", text(t, "history.save.create.option")],
                    ...entries.map(
                      (entry) =>
                        [
                          entry.id,
                          (entry.name || entry.snapshot.record.config.mode) +
                            " · " +
                            new Date(entry.time).toLocaleString(i18n.language, {
                              hour12: false,
                            }),
                        ] as const,
                    ),
                  ]}
                  onChange={(key) => {
                    setId(key);
                    setName(
                      entries.find((item) => item.id === key)?.name ?? "",
                    );
                  }}
                />
              )}
              <input
                ref={field}
                aria-label={text(t, "history.save.name.label")}
                placeholder={text(t, "history.save.name.label")}
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <div>
                <Button type="button" onClick={() => setEditing(false)}>
                  {text(t, "shared.cancel.action")}
                </Button>
                <Button type="submit" variant={id ? "danger" : "primary"}>
                  {text(
                    t,
                    id
                      ? "history.save.overwrite.action"
                      : "history.save.create.action",
                  )}
                </Button>
              </div>
            </form>
          ) : (
            <>
              <Button
                data-cancel=""
                ref={primary}
                type="button"
                variant="primary"
                onClick={resume}
              >
                {text(t, "match.resume.action")}
                <span data-key-slot="" />
              </Button>
              <Button
                type="button"
                onClick={() => setEditing(true)}
                disabled={saved}
              >
                {text(
                  t,
                  saved
                    ? "history.save.saved.status"
                    : "history.save.manual.action",
                )}
                <span data-key-slot="" />
              </Button>
              <StatisticsButton />
              <Button
                type="button"
                onClick={() => {
                  if (saveAndExit() === "saved") onSavedExit();
                }}
              >
                {text(t, "history.save.exit.action")}
                <span data-key-slot="" />
              </Button>
              <footer>
                <span id={warning}>{text(t, "match.leave.hint")}</span>
                <Button
                  type="button"
                  variant="danger"
                  aria-describedby={warning}
                  onClick={() => {
                    if (abandon() === "removed") onAbandon();
                  }}
                >
                  {text(t, "match.abandon.action")}
                  <span data-key-slot="" />
                </Button>
              </footer>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
