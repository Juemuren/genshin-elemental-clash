import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../game/messages";
import { Button } from "../../shared/ui/Button";
import { Panel, PanelFooter, PanelScrollBody } from "../../shared/ui/Panel";
import { DialogHeader, exchangeLayout, type Session } from "./DialogHeader";
import * as S from "./styles";
export const failureLabels = {
  timeout: "lan.error.timeout",
  unreachable: "lan.error.unreachable",
  disconnected: "lan.error.disconnected",
  resolutionError: "lan.error.resolutionError",
  signalError: "lan.error.signalError",
  gatherError: "lan.error.gatherError",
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
      aria-label={copy(t, "lan.diagnostics.title")}
    >
      <PanelScrollBody>
        <S.DialogContent>
          <DialogHeader
            title={copy(t, "lan.diagnostics.title")}
            hint={allowConnect ? copy(t, "lan.help.connectHint") : undefined}
            close={close}
          />
          <p>{copy(t, "lan.diagnostics.privacy")}</p>
          <textarea
            aria-label={copy(t, "lan.diagnostics.title")}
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
                  : "lan.diagnostics.selectLog",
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
                {copy(t, "lan.diagnostics.connectGuest")}
              </Button>
            )}
            <Button type="button" onClick={copyLog}>
              {copy(t, "lan.diagnostics.copyLog")}
            </Button>
          </PanelFooter>
        </S.DialogContent>
      </PanelScrollBody>
    </Panel>
  );
}
