import { Check, ClipboardPaste, Copy, QrCode, ScanLine } from "lucide-react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { text } from "../../shared/i18n/translator";
import { Button } from "../../shared/ui/Button";
import { failureLabels } from "./Diagnostics";
import type { Session } from "./DialogHeader";
import * as S from "./styles";
export function Exchange({
  room,
  host,
  retry,
}: {
  room: Session;
  host: boolean;
  retry: () => void;
}) {
  const { t } = useTranslation();
  const { output, status, reason, copied, setModal } = room;
  const ready = status === "ready";
  const waiting = status === "waiting";
  if (status === "failed")
    return (
      <>
        <h1>{text(t, "multiplayer.connection.failure.title")}</h1>
        <p role="alert">{text(t, failureLabels[reason])}</p>
        <S.Actions data-region="actions" data-hint-area="compact">
          <Button type="button" variant="primary" onClick={retry}>
            {text(t, "multiplayer.connection.retry.action")}
          </Button>
        </S.Actions>
      </>
    );
  if (status === "working" || status === "preparing" || (host && waiting))
    return (
      <h1 role="status">
        {text(
          t,
          waiting
            ? "multiplayer.connection.connecting.status"
            : "multiplayer.room.preparing.status",
        )}
      </h1>
    );
  const copyLabel = () => {
    if (copied) {
      return "multiplayer.code.copied.status";
    }
    if (host) {
      return "multiplayer.exchange.offer.copy.action";
    }
    return "multiplayer.exchange.answer.copy.action";
  };
  const exchangeTitle = () => {
    if (host) {
      return "multiplayer.exchange.invite.title";
    }
    if (waiting) {
      return "multiplayer.exchange.reply.title";
    }
    return "multiplayer.exchange.join.title";
  };
  return (
    <motion.div
      key={status}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
    >
      <h1>{text(t, exchangeTitle())}</h1>
      {output && (
        <S.Actions data-region="actions" data-hint-area="compact">
          <Button type="button" variant="primary" onClick={room.copyCode}>
            {copied ? <Check /> : <Copy />}
            {text(t, copyLabel())}
          </Button>
          <Button type="button" onClick={() => setModal("show")}>
            <QrCode />
            {text(t, "multiplayer.exchange.qr.action")}
          </Button>
        </S.Actions>
      )}
      {host && <h2>{text(t, "multiplayer.exchange.answer.receive.title")}</h2>}
      {ready && (
        <S.Actions data-region="actions" data-hint-area="compact">
          <Button
            type="button"
            variant={host ? undefined : "primary"}
            onClick={room.pasteCode}
          >
            <ClipboardPaste />
            {text(
              t,
              host
                ? "multiplayer.exchange.answer.paste.action"
                : "multiplayer.exchange.offer.paste.action",
            )}
          </Button>
          <Button type="button" onClick={() => setModal("scan")}>
            <ScanLine />
            {text(t, "multiplayer.exchange.scan.action")}
          </Button>
        </S.Actions>
      )}
    </motion.div>
  );
}
