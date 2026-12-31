import { css } from "@emotion/react";
import { ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { useSaves } from "../../features/saves/index";
import { downloadSnapshot } from "../../features/saves/Summary";
import { dismissFallback, llmRuntime } from "../../game/ai/llm-runtime";
import type { ExactProps } from "../../shared/exactProps";
import { text } from "../../shared/i18n/translator";
import { CloseButton } from "../../shared/ui/Button";

const errorLabels = {
  autoFailed: "history.save.auto.error",
  deleteFailed: "history.record.delete.error",
  isolateFailed: "history.isolation.error",
  isolatedAuto: "history.isolation.auto.status",
  isolatedRecords: "history.isolation.records.status",
  manualFailed: "history.save.manual.error",
  progressFailed: "app.progress.save.error",
  readFailed: "history.storage.read.error",
  replayFailed: "history.replay.save.error",
  settingFailed: "app.settings.save.error",
} as const;

const notice = css({
  position: "absolute",
  bottom: 20,
  left: "50%",
  transform: "translateX(-50%)",
  width: "max-content",
  maxWidth: "92%",
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) auto",
  alignItems: "center",
  columnGap: 16,
  lineHeight: 1.6,
  borderRadius: 12,
  boxShadow: "0 6px 20px var(--shadow-strong)",
  border: "1px solid var(--hud-border)",
  fontSize: 14,
  background: "var(--panel)",
  padding: "8px 8px 8px 18px",
  zIndex: 20,
});

const action = css({
  gridColumn: 1,
  gridRow: 2,
  justifySelf: "start",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "6px 0",
  background: "transparent",
  border: 0,
  color: "var(--accent)",
  "&:hover": { color: "var(--accent-hover)", textDecoration: "underline" },
});

export function ErrorNotice<P>({
  openUnreadable,
}: ExactProps<
  {
    openUnreadable: (() => void) | undefined;
  },
  P
>) {
  const { t } = useTranslation();
  const error = useSaves((s) => s.error);
  const dismiss = useSaves((s) => s.dismiss);
  const hasUnreadable = useSaves((s) => s.unreadable.length > 0);
  const fallback = useStore(llmRuntime.state, (state) =>
    state.kind === "ready" ? state.fallback : undefined,
  );
  if (!error)
    return fallback ? (
      <div role="alert" css={notice}>
        <span>{text(t, `app.settings.llm.${fallback}Fallback.error`)}</span>
        <CloseButton
          label={text(t, "shared.close.action")}
          onClick={dismissFallback}
        />
      </div>
    ) : null;
  return (
    <div role="alert" css={notice}>
      <span>
        {error.full && (
          <span css={{ color: "var(--accent-hover)", marginInlineEnd: 10 }}>
            {text(t, "history.storage.full.error")}
          </span>
        )}
        {text(t, errorLabels[error.kind])}
      </span>
      {(error.kind === "isolatedAuto" || error.kind === "isolatedRecords") &&
        hasUnreadable &&
        openUnreadable && (
          <button
            css={action}
            type="button"
            onClick={() => {
              dismiss();
              openUnreadable();
            }}
          >
            {text(t, "history.isolation.view.action")}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        )}
      {error.backup && (
        <button
          css={action}
          type="button"
          onClick={() => error.backup && downloadSnapshot(error.backup)}
        >
          {text(t, "history.backup.export.action")}
        </button>
      )}
      <CloseButton label={text(t, "shared.close.action")} onClick={dismiss} />
    </div>
  );
}
