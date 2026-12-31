import { Check, ClipboardPaste, Copy, QrCode, ScanLine } from "lucide-react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { copy } from "../../game/messages";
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
        <h1>{copy(t, "lan.failure")}</h1>
        <p role="alert">{copy(t, failureLabels[reason])}</p>
        <S.Actions data-region="actions" data-hint-area="compact">
          <Button type="button" variant="primary" onClick={retry}>
            {copy(t, "lan.retry")}
          </Button>
        </S.Actions>
      </>
    );
  if (status === "working" || status === "preparing" || (host && waiting))
    return (
      <h1 role="status">
        {copy(t, waiting ? "lan.connecting" : "lan.working")}
      </h1>
    );
  const copyLabel = () => {
    if (copied) {
      return "lan.copied";
    }
    if (host) {
      return "lan.exchange.copyOffer";
    }
    return "lan.exchange.copyAnswer";
  };
  const exchangeTitle = () => {
    if (host) {
      return "lan.exchange.invite";
    }
    if (waiting) {
      return "lan.exchange.returnCode";
    }
    return "lan.exchange.joinTitle";
  };
  return (
    <motion.div
      key={status}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
    >
      <h1>{copy(t, exchangeTitle())}</h1>
      {output && (
        <S.Actions data-region="actions" data-hint-area="compact">
          <Button type="button" variant="primary" onClick={room.copyCode}>
            {copied ? <Check /> : <Copy />}
            {copy(t, copyLabel())}
          </Button>
          <Button type="button" onClick={() => setModal("show")}>
            <QrCode />
            {copy(t, "lan.exchange.qr")}
          </Button>
        </S.Actions>
      )}
      {host && <h2>{copy(t, "lan.exchange.receiveAnswer")}</h2>}
      {ready && (
        <S.Actions data-region="actions" data-hint-area="compact">
          <Button
            type="button"
            variant={host ? undefined : "primary"}
            onClick={room.pasteCode}
          >
            <ClipboardPaste />
            {copy(
              t,
              host ? "lan.exchange.pasteReply" : "lan.exchange.pasteInvite",
            )}
          </Button>
          <Button type="button" onClick={() => setModal("scan")}>
            <ScanLine />
            {copy(t, "lan.exchange.scan")}
          </Button>
        </S.Actions>
      )}
    </motion.div>
  );
}
