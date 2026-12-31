import { css } from "@emotion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../features/session";
import {
  calls,
  type DecisionStat,
  type LlmStatistics,
  summarize,
  usageOf,
} from "../../game/ai/llm-statistics";
import { copy } from "../../game/messages";
import { contextLevels } from "../../game/preferences";
import { radius, spacing } from "../../shared/styles/tokens";
import { Button, CloseButton } from "../../shared/ui/Button";
import { Choice } from "../../shared/ui/Choice";
import { HelpTip } from "../../shared/ui/HelpTip";
import { Panel, PanelHeader, PanelScrollBody } from "../../shared/ui/Panel";

const tabs = css({
  display: "flex",
  flexWrap: "wrap",
  gap: spacing.sm,
  alignItems: "center",
  "button[aria-pressed=true]": {
    color: "var(--accent)",
    borderColor: "var(--accent)",
  },
});
const content = css({
  display: "grid",
  gap: spacing.md,
  fontVariantNumeric: "tabular-nums",
  "h3,p,dl,dd": { margin: 0 },
  h3: { fontSize: "1rem", color: "var(--accent)" },
  dl: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,150px),1fr))",
    gap: spacing.sm,
  },
  "dl > div, details": {
    padding: spacing.md,
    background: "var(--inset)",
    borderRadius: radius.lg,
    minWidth: 0,
  },
  dt: {
    color: "var(--text-muted)",
    display: "flex",
    alignItems: "center",
    minHeight: "1.6em",
    fontSize: "0.9rem",
  },
  dd: { fontSize: "1.15rem", fontWeight: 600, overflowWrap: "anywhere" },
  summary: {
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  "summary::before": { content: '"▸"', color: "var(--accent)" },
  "details[open] > summary::before": { content: '"▾"' },
  "details > div": { display: "grid", gap: spacing.sm, marginTop: spacing.md },
  "summary strong": { color: "var(--accent)", marginLeft: "auto" },
  pre: {
    userSelect: "text",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    margin: 0,
  },
});
const usageKeys = [
  "input",
  "cachedInput",
  "output",
  "thinking",
  "total",
] as const;
const phases = ["draw", "play", "discard", "answer"] as const;
function duration(ms?: number) {
  if (ms === undefined) return "—";
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
}

function Overview({ rows }: { rows: DecisionStat[] }) {
  const { t } = useTranslation();
  const stats = summarize(rows);
  return (
    <>
      <dl>
        {(["decisions", "requests", "forced", "cancelled"] as const).map(
          (key) => (
            <div key={key}>
              <dt>{copy(t, `match.llmStats.${key}`)}</dt>
              <dd>{stats[key]}</dd>
            </div>
          ),
        )}
      </dl>
      <dl>
        <div>
          <dt>
            {copy(t, "match.llmStats.rate")}
            <HelpTip
              label={copy(t, "common.helpLabel", {
                label: copy(t, "match.llmStats.rate"),
              })}
              text={copy(t, "match.llmStats.rateHelp")}
            />
          </dt>
          <dd>
            {stats.attempted
              ? `${((100 * stats.success) / stats.attempted).toFixed(1)}% · ${stats.success}/${stats.attempted}`
              : "—"}
          </dd>
        </div>
        {(["mean", "p90", "max"] as const).map((key) => (
          <div key={key}>
            <dt>{copy(t, `match.llmStats.${key}`)}</dt>
            <dd>{duration(stats[key])}</dd>
          </div>
        ))}
      </dl>
      <h3>{copy(t, "match.llmStats.outcome")}</h3>
      <dl>
        {(
          ["success", "timeout", "invalid", "failed", "unavailable"] as const
        ).map((key) => (
          <div key={key}>
            <dt>{copy(t, `match.llmStats.${key}`)}</dt>
            <dd>{stats[key]}</dd>
          </div>
        ))}
      </dl>
      <h3>{copy(t, "match.llmStats.usage")}</h3>
      <dl>
        {usageKeys.map((key) => (
          <div key={key}>
            <dt>{copy(t, `match.llmStats.${key}`)}</dt>
            <dd>{stats.usage[key] ?? "—"}</dd>
          </div>
        ))}
      </dl>
      {stats.missing > 0 && (
        <small>
          {copy(t, "match.llmStats.missing", { count: stats.missing })}
        </small>
      )}
      <h3>{copy(t, "match.llmStats.levels")}</h3>
      <dl>
        {contextLevels.map((level) => (
          <div key={level}>
            <dt>{copy(t, `settings.llm.context_${level}`)}</dt>
            <dd>{stats.levels[level]}</dd>
          </div>
        ))}
        <div>
          <dt>{copy(t, "match.llmStats.downgrades")}</dt>
          <dd>{stats.downgrades}</dd>
        </div>
      </dl>
    </>
  );
}

function download(value: unknown, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function RecordDetails({ row, index }: { row: DecisionStat; index: number }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const requests = calls(row);
  const usage = usageOf(requests);
  const outcome = copy(t, `match.llmStats.${row.outcome}`);
  const policies = {
    success: copy(t, "settings.llm.name"),
    forced: copy(t, "match.llmStats.forced"),
    cancelled: "—",
    failed: copy(t, "match.llmStats.basic"),
    invalid: copy(t, "match.llmStats.basic"),
    timeout: copy(t, "match.llmStats.basic"),
    unavailable: copy(t, "match.llmStats.basic"),
  };
  return (
    <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary>
        <span>#{index}</span>
        <span>
          {copy(t, "match.llmStats.seatNumber", { number: row.seat + 1 })}
        </span>
        <span>{copy(t, `settings.llm.${row.phase}`)}</span>
        <span>{duration(row.ms)}</span>
        <strong>{outcome}</strong>
      </summary>
      {expanded && (
        <div>
          <dl>
            <div>
              <dt>{copy(t, "match.llmStats.policy")}</dt>
              <dd>{policies[row.outcome]}</dd>
            </div>
            <div>
              <dt>{copy(t, "settings.llm.modelName")}</dt>
              <dd>
                {requests.length
                  ? (row.model ?? copy(t, "settings.llm.browser"))
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>{copy(t, "match.llmStats.requests")}</dt>
              <dd>{requests.length}</dd>
            </div>
            <div>
              <dt>{copy(t, "settings.llm.context")}</dt>
              <dd>
                {requests
                  .map((a) => copy(t, `settings.llm.context_${a.detail}`))
                  .join(" → ") || "—"}
              </dd>
            </div>
          </dl>
          <h3>{copy(t, "match.llmStats.usage")}</h3>
          <dl>
            {usageKeys.map((key) => (
              <div key={key}>
                <dt>{copy(t, `match.llmStats.${key}`)}</dt>
                <dd>{usage[key] ?? "—"}</dd>
              </div>
            ))}
          </dl>
          {import.meta.env.DEV && (
            <>
              <h3>{copy(t, "match.llmStats.diagnostics")}</h3>
              {row.attempts.map((a) => (
                <details key={`${a.detail}-${a.historyCount}`}>
                  <summary>
                    {copy(t, `settings.llm.context_${a.detail}`)} ·{" "}
                    {copy(t, `match.llmStats.${a.status}`)}
                  </summary>
                  {a.debug && <pre>{JSON.stringify(a.debug, null, 2)}</pre>}
                </details>
              ))}
              <Button
                type="button"
                onClick={() => download(row, `decision-${index}.json`)}
              >
                {copy(t, "match.llmStats.exportOne")}
              </Button>
            </>
          )}
        </div>
      )}
    </details>
  );
}

function StatisticsPanel({
  stats,
  close,
}: {
  stats: LlmStatistics;
  close: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [seat, setSeat] = useState(-1);
  const [phase, setPhase] = useState<"all" | DecisionStat["phase"]>("all");
  const [tab, setTab] = useState<"overview" | "details">("overview");
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  const filtered = stats.rows
    .map((row, i) => ({ row, index: i + 1 }))
    .filter(
      ({ row }) =>
        (seat === -1 || row.seat === seat) &&
        (phase === "all" || row.phase === phase),
    );
  return (
    <Panel
      ref={dialog}
      layout={{ width: 1000, height: 740, scroll: "body" }}
      aria-label={copy(t, "match.llmStats.title")}
      onClose={close}
    >
      <PanelHeader>
        <strong>{copy(t, "match.llmStats.title")}</strong>
        <CloseButton
          label={copy(t, "common.close")}
          onClick={() => dialog.current?.close()}
        />
      </PanelHeader>
      <PanelScrollBody key={`${seat}-${phase}-${tab}`}>
        <div css={content}>
          <div css={tabs}>
            {(["overview", "details"] as const).map((key) => (
              <Button
                key={key}
                type="button"
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
              >
                {copy(t, `match.llmStats.${key}`)}
              </Button>
            ))}
            <Choice
              label={copy(t, "match.llmStats.seat")}
              value={seat}
              options={[
                [-1, copy(t, "match.llmStats.allSeats")],
                ...stats.seats.map(
                  (s) =>
                    [
                      s,
                      copy(t, "match.llmStats.seatNumber", { number: s + 1 }),
                    ] as const,
                ),
              ]}
              onChange={setSeat}
            />
            <Choice
              label={copy(t, "match.llmStats.phase")}
              value={phase}
              options={[
                ["all", copy(t, "match.llmStats.allPhases")],
                ...phases.map(
                  (key) => [key, copy(t, `settings.llm.${key}`)] as const,
                ),
              ]}
              onChange={setPhase}
            />
            {import.meta.env.DEV && (
              <Button
                type="button"
                disabled={!stats.rows.length}
                onClick={() => download(stats.rows, "decisions.json")}
              >
                {copy(t, "match.llmStats.exportAll")}
              </Button>
            )}
          </div>
          {!filtered.length && <p>{copy(t, "match.llmStats.none")}</p>}
          {filtered.length > 0 && tab === "overview" && (
            <Overview rows={filtered.map((item) => item.row)} />
          )}
          {tab === "details" &&
            filtered
              .reverse()
              .map(({ row, index }) => (
                <RecordDetails key={index} row={row} index={index} />
              ))}
        </div>
      </PanelScrollBody>
    </Panel>
  );
}

export function StatisticsButton() {
  const { t } = useTranslation();
  const stats = useMatch((s) => s.statistics);
  const [host, setHost] = useState<HTMLElement | null>(null);
  if (!stats) return null;
  return (
    <>
      <Button
        type="button"
        aria-haspopup="dialog"
        onClick={(e) => setHost(e.currentTarget.closest("main"))}
      >
        {copy(t, "match.llmStats.title")}
        <span data-key-slot="" />
      </Button>
      {host &&
        createPortal(
          <StatisticsPanel stats={stats} close={() => setHost(null)} />,
          host,
        )}
    </>
  );
}
