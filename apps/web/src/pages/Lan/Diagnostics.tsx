import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { text } from "../../shared/i18n/translator";
import { Button } from "../../shared/ui/Button";
import { Panel, PanelFooter, PanelScrollBody } from "../../shared/ui/Panel";
import { DialogHeader, exchangeLayout, type Session } from "./DialogHeader";
import * as S from "./styles";
export const failureLabels = {
  timeout: "multiplayer.connection.timeout.error",
  unreachable: "multiplayer.connection.unreachable.error",
  disconnected: "multiplayer.disconnect.error",
  resolutionError: "multiplayer.match.resolve.error",
  signalError: "multiplayer.connection.signal.error",
  gatherError: "multiplayer.connection.gather.error",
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
      aria-label={text(t, "multiplayer.diagnostics.title")}
    >
      <PanelScrollBody>
        <S.DialogContent>
          <DialogHeader
            title={text(t, "multiplayer.diagnostics.title")}
            hint={
              allowConnect
                ? text(t, "multiplayer.diagnostics.connect.hint")
                : undefined
            }
            close={close}
          />
          <p>{text(t, "multiplayer.diagnostics.privacy.hint")}</p>
          <textarea
            aria-label={text(t, "multiplayer.diagnostics.title")}
            readOnly
            ref={field}
            value={log}
            spellCheck={false}
          />
          {feedback && (
            <p role="status">
              {text(
                t,
                feedback === "copied"
                  ? "multiplayer.code.copied.status"
                  : "multiplayer.diagnostics.selectLog.hint",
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
                {text(t, "multiplayer.diagnostics.connect.action")}
              </Button>
            )}
            <Button type="button" onClick={copyLog}>
              {text(t, "multiplayer.diagnostics.copyLog.action")}
            </Button>
          </PanelFooter>
        </S.DialogContent>
      </PanelScrollBody>
    </Panel>
  );
}
