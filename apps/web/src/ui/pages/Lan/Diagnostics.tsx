import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button";
import { Panel, PanelFooter, PanelScrollBody } from "../../components/Panel";
import { copy } from "../../i18n";
import { DialogHeader, exchangeLayout, type Session } from "./DialogHeader";
import * as S from "./styles";
export const failureLabels = {
  timeout: "lanError.timeout",
  unreachable: "lanError.unreachable",
  disconnected: "lanError.disconnected",
  resolutionError: "lanError.resolutionError",
  signalError: "lanError.signalError",
  gatherError: "lanError.gatherError",
} as const;

export function Diagnostics({
  room,
  close,
  allowConnect,
}: {
  allowConnect: boolean;
  room: Session;
  close: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [feedback, setFeedback] = useState<"copied" | "selectLog">();
  const [report, setReport] = useState(room.report);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  useEffect(() => {
    setReport(room.report());
    const timer = setInterval(() => setReport(room.report()), 500);
    return () => clearInterval(timer);
  }, [room.report]);
  const log = [
    room.status === "failed" ? room.reason : room.status,
    `override=${room.address || "-"}`,
    report,
  ].join("\n");
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(undefined), 2500);
    return () => clearTimeout(timer);
  }, [feedback]);
  async function copyLog() {
    try {
      await navigator.clipboard.writeText(log);
    } catch {
      field.current?.focus();
      field.current?.select();
      try {
        if (document.execCommand("copy")) return setFeedback("copied");
      } catch {
        // 保持选中，允许手动复制。
      }
      setFeedback("selectLog");
      return;
    }
    setFeedback("copied");
  }
  return (
    <Panel
      layout={exchangeLayout}
      ref={dialog}
      onCancel={close}
      aria-label={copy(t, "lanDiagnostics.title")}
    >
      <PanelScrollBody>
        <S.DialogContent>
          <DialogHeader
            title={copy(t, "lanDiagnostics.title")}
            hint={allowConnect ? copy(t, "lanHelp.connectHint") : undefined}
            close={close}
          />
          <p>{copy(t, "lanDiagnostics.privacy")}</p>
          <textarea
            aria-label={copy(t, "lanDiagnostics.title")}
            readOnly
            ref={field}
            value={log}
            spellCheck={false}
          />
          {feedback && (
            <p role="status">
              {copy(
                t,
                feedback === "copied"
                  ? "lan.copied"
                  : "lanDiagnostics.selectLog",
              )}
            </p>
          )}
          <PanelFooter>
            {allowConnect && (
              <Button
                type="button"
                onClick={() => {
                  close();
                  room.connect();
                }}
              >
                {copy(t, "lanDiagnostics.connectGuest")}
              </Button>
            )}
            <Button type="button" onClick={copyLog}>
              {copy(t, "lanDiagnostics.copyLog")}
            </Button>
          </PanelFooter>
        </S.DialogContent>
      </PanelScrollBody>
    </Panel>
  );
}
