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
import { contextLevels } from "../../game/preferences";
import { text } from "../../shared/i18n/translator";
import { radius, spacing } from "../../shared/styles/tokens";
import symbols from "../../shared/symbols.json";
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
  if (ms === undefined) return symbols.unavailable;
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
              <dt>{text(t, `match.llmStats.${key}.label`)}</dt>
              <dd>{stats[key]}</dd>
            </div>
          ),
        )}
      </dl>
      <dl>
        <div>
          <dt>
            {text(t, "match.llmStats.rate.label")}
            <HelpTip
              label={text(t, "shared.help.accessibleName", {
                label: text(t, "match.llmStats.rate.label"),
              })}
              text={text(t, "match.llmStats.rateHelp.label")}
            />
          </dt>
          <dd>
            {stats.attempted
              ? `${((100 * stats.success) / stats.attempted).toFixed(1)}% · ${stats.success}/${stats.attempted}`
              : symbols.unavailable}
          </dd>
        </div>
        {(["mean", "p90", "max"] as const).map((key) => (
          <div key={key}>
            <dt>{text(t, `match.llmStats.${key}.label`)}</dt>
            <dd>{duration(stats[key])}</dd>
          </div>
        ))}
      </dl>
      <h3>{text(t, "match.llmStats.outcome.label")}</h3>
      <dl>
        {(
          ["success", "timeout", "invalid", "failed", "unavailable"] as const
        ).map((key) => (
          <div key={key}>
            <dt>{text(t, `match.llmStats.${key}.label`)}</dt>
            <dd>{stats[key]}</dd>
          </div>
        ))}
      </dl>
      <h3>{text(t, "match.llmStats.usage.label")}</h3>
      <dl>
        {usageKeys.map((key) => (
          <div key={key}>
            <dt>{text(t, `match.llmStats.${key}.label`)}</dt>
            <dd>{stats.usage[key] ?? symbols.unavailable}</dd>
          </div>
        ))}
      </dl>
      {stats.missing > 0 && (
        <small>
          {text(t, "match.llmStats.missing.status", { count: stats.missing })}
        </small>
      )}
      <h3>{text(t, "match.llmStats.levels.label")}</h3>
      <dl>
        {contextLevels.map((level) => (
          <div key={level}>
            <dt>{text(t, `app.settings.llm.context.${level}.option`)}</dt>
            <dd>{stats.levels[level]}</dd>
          </div>
        ))}
        <div>
          <dt>{text(t, "match.llmStats.downgrades.label")}</dt>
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
  const outcome = text(t, `match.llmStats.${row.outcome}.label`);
  const policies = {
    success: text(t, "app.settings.llm.name"),
    forced: text(t, "match.llmStats.forced.label"),
    cancelled: symbols.unavailable,
    failed: text(t, "match.llmStats.basic.label"),
    invalid: text(t, "match.llmStats.basic.label"),
    timeout: text(t, "match.llmStats.basic.label"),
    unavailable: text(t, "match.llmStats.basic.label"),
  };
  return (
    <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary>
        <span>#{index}</span>
        <span>
          {text(t, "match.llmStats.seatNumber.label", { number: row.seat + 1 })}
        </span>
        <span>{text(t, `app.settings.llm.${row.phase}.option`)}</span>
        <span>{duration(row.ms)}</span>
        <strong>{outcome}</strong>
      </summary>
      {expanded && (
        <div>
          <dl>
            <div>
              <dt>{text(t, "match.llmStats.policy.label")}</dt>
              <dd>{policies[row.outcome]}</dd>
            </div>
            <div>
              <dt>{text(t, "app.settings.llm.modelName.label")}</dt>
              <dd>
                {requests.length
                  ? (row.model ?? text(t, "app.settings.llm.browser.option"))
                  : symbols.unavailable}
              </dd>
            </div>
            <div>
              <dt>{text(t, "match.llmStats.requests.label")}</dt>
              <dd>{requests.length}</dd>
            </div>
            <div>
              <dt>{text(t, "app.settings.llm.context.label")}</dt>
              <dd>
                {requests
                  .map((a) =>
                    text(t, `app.settings.llm.context.${a.detail}.option`),
                  )
                  .join(` ${symbols.arrows.right} `) || symbols.unavailable}
              </dd>
            </div>
          </dl>
          <h3>{text(t, "match.llmStats.usage.label")}</h3>
          <dl>
            {usageKeys.map((key) => (
              <div key={key}>
                <dt>{text(t, `match.llmStats.${key}.label`)}</dt>
                <dd>{usage[key] ?? symbols.unavailable}</dd>
              </div>
            ))}
          </dl>
          {import.meta.env.DEV && (
            <>
              <h3>{text(t, "match.llmStats.diagnostics.label")}</h3>
              {row.attempts.map((a) => (
                <details key={`${a.detail}-${a.historyCount}`}>
                  <summary>
                    {text(t, `app.settings.llm.context.${a.detail}.option`)} ·{" "}
                    {text(t, `match.llmStats.${a.status}.label`)}
                  </summary>
                  {a.debug && <pre>{JSON.stringify(a.debug, null, 2)}</pre>}
                </details>
              ))}
              <Button
                type="button"
                onClick={() => download(row, `decision-${index}.json`)}
              >
                {text(t, "match.llmStats.exportOne.action")}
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
      aria-label={text(t, "match.llmStats.title")}
      onClose={close}
    >
      <PanelHeader>
        <strong>{text(t, "match.llmStats.title")}</strong>
        <CloseButton
          label={text(t, "shared.close.action")}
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
                {text(t, `match.llmStats.${key}.label`)}
              </Button>
            ))}
            <Choice
              label={text(t, "match.llmStats.seat.label")}
              value={seat}
              options={[
                [-1, text(t, "match.llmStats.allSeats.label")],
                ...stats.seats.map(
                  (s) =>
                    [
                      s,
                      text(t, "match.llmStats.seatNumber.label", {
                        number: s + 1,
                      }),
                    ] as const,
                ),
              ]}
              onChange={setSeat}
            />
            <Choice
              label={text(t, "match.llmStats.phase.label")}
              value={phase}
              options={[
                ["all", text(t, "match.llmStats.allPhases.label")],
                ...phases.map(
                  (key) =>
                    [key, text(t, `app.settings.llm.${key}.option`)] as const,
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
                {text(t, "match.llmStats.exportAll.action")}
              </Button>
            )}
          </div>
          {!filtered.length && <p>{text(t, "match.llmStats.none.status")}</p>}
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
        {text(t, "match.llmStats.title")}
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
