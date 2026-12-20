import {
  Activity,
  Check,
  ClipboardPaste,
  Copy,
  FileText,
  QrCode,
  ScanLine,
  Settings2,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import cardBack from "../../../../assets/card-back.svg";
import { validAddress } from "../../../application/lan/peer";
import { useMatch } from "../../../application/match";
import { Button, ButtonIcon, CloseButton } from "../../components/Button";
import { copy } from "../../i18n";
import { LanCode } from "../LanCode";
import { useRoom } from "./hooks";
import { RoomPanel } from "./Lobby";
import * as S from "./styles";

type Session = ReturnType<typeof useRoom>;

function Diagnostics({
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
    <S.Dialog
      ref={dialog}
      onCancel={close}
      aria-label={copy(t, "lan.diagnostics")}
    >
      <header>
        <strong>{copy(t, "lan.diagnostics")}</strong>
        <CloseButton label={copy(t, "lan.close")} onClick={close} />
      </header>
      <p>{copy(t, "lan.privacy")}</p>
      <textarea
        aria-label={copy(t, "lan.diagnostics")}
        readOnly
        ref={field}
        value={log}
        spellCheck={false}
      />
      {feedback && <p role="status">{copy(t, `lan.${feedback}`)}</p>}
      {allowConnect && <p>{copy(t, "lan.connectHint")}</p>}
      <footer>
        {allowConnect && (
          <Button
            type="button"
            onClick={() => {
              close();
              room.connect();
            }}
          >
            {copy(t, "lan.connectGuest")}
          </Button>
        )}
        <Button type="button" onClick={copyLog}>
          {copy(t, "lan.copyLog")}
        </Button>
      </footer>
    </S.Dialog>
  );
}
function Details({ room, host }: { room: Session; host: boolean }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [ip, setIp] = useState(room.address);
  const manual = room.modal === "manual";
  const settings = room.modal === "settings";
  const label = copy(
    t,
    manual
      ? host
        ? "lan.receiveAnswer"
        : "lan.receiveOffer"
      : host
        ? "lan.offer"
        : "lan.answer",
  );
  const transfer = room.modal === "transfer";
  const title = transfer
    ? copy(t, "lan.transfer")
    : settings
      ? copy(t, "lan.settings")
      : label;
  const close = () => room.setModal(undefined);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    field.current?.focus();
    field.current?.select();
    return () => node?.close();
  }, []);
  return (
    <S.Dialog ref={dialog} aria-label={title} onCancel={close}>
      <header>
        <strong>{title}</strong>
        <CloseButton label={copy(t, "lan.close")} onClick={close} />
      </header>
      {transfer ? (
        <>
          <p>{copy(t, "lan.hint")}</p>
          <S.Actions>
            {room.output && (
              <Button type="button" onClick={() => room.setModal("text")}>
                <Copy />
                {copy(t, "lan.viewCode")}
              </Button>
            )}
            {room.status === "ready" && (
              <Button type="button" onClick={room.openManual}>
                <ClipboardPaste />
                {copy(t, "lan.enterCode")}
              </Button>
            )}
          </S.Actions>
        </>
      ) : settings ? (
        <Settings room={room} ip={ip} change={setIp} close={close} />
      ) : (
        <>
          <p>{copy(t, manual ? "lan.manualPaste" : "lan.manual")}</p>
          <textarea
            ref={field}
            spellCheck={false}
            aria-label={label}
            readOnly={!manual}
            defaultValue={manual ? "" : room.output}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              if (manual && e.target.value.trim())
                void room.accept(e.target.value);
            }}
          />
          {manual && room.invalid && (
            <p role="alert">{copy(t, "lan.invalid")}</p>
          )}
        </>
      )}
    </S.Dialog>
  );
}

function Settings({
  room,
  ip,
  change,
  close,
}: {
  room: Session;
  ip: string;
  change: (ip: string) => void;
  close: () => void;
}) {
  const { t } = useTranslation();
  const valid = !ip.trim() || validAddress(ip.trim());
  return (
    <>
      {room.canOverride && (
        <>
          <label>
            {copy(t, "lan.address")}
            <input
              value={ip}
              maxLength={15}
              placeholder="192.168.1.20"
              autoComplete="off"
              onChange={(e) => change(e.target.value)}
            />
          </label>
          {!valid ? (
            <p role="alert">{copy(t, "lan.badAddress")}</p>
          ) : (
            <p>{copy(t, ip.trim() ? "lan.shareAddress" : "lan.addressHint")}</p>
          )}
        </>
      )}
      <footer>
        <Button
          type="button"
          variant="primary"
          disabled={!valid}
          onClick={() => {
            if (room.address !== ip.trim()) room.updateAddress(ip.trim());
            close();
          }}
        >
          {copy(t, "lan.done")}
        </Button>
      </footer>
    </>
  );
}

function Exchange({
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
        <p role="alert">{copy(t, `lan.${reason}`)}</p>
        <S.Actions>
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
  return (
    <motion.div
      key={status}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
    >
      <h1>
        {copy(
          t,
          host ? "lan.invite" : waiting ? "lan.returnCode" : "lan.joinTitle",
        )}
      </h1>
      <p role="status">
        {copy(
          t,
          host ? "lan.hostHint" : waiting ? "lan.waitHost" : "lan.guestHint",
        )}
      </p>
      {output && (
        <S.Actions>
          <Button type="button" variant="primary" onClick={room.copyCode}>
            {copied ? <Check /> : <Copy />}
            {copy(
              t,
              copied ? "lan.copied" : host ? "lan.copyOffer" : "lan.copyAnswer",
            )}
          </Button>
          <Button type="button" onClick={() => setModal("show")}>
            <QrCode />
            {copy(t, "lan.qr")}
          </Button>
        </S.Actions>
      )}
      {host && <h2>{copy(t, "lan.gotReply")}</h2>}
      {ready && (
        <S.Actions>
          <Button
            type="button"
            variant={host ? undefined : "primary"}
            onClick={room.pasteCode}
          >
            <ClipboardPaste />
            {copy(t, host ? "lan.pasteReply" : "lan.pasteInvite")}
          </Button>
          <Button type="button" onClick={() => setModal("scan")}>
            <ScanLine />
            {copy(t, "lan.scan")}
          </Button>
        </S.Actions>
      )}
    </motion.div>
  );
}

export function Lan() {
  const [host, setHost] = useState(true);
  const [attempt, setAttempt] = useState(0);
  return (
    <Room
      key={String(host) + attempt}
      host={host}
      change={setHost}
      retry={() => setAttempt((n) => n + 1)}
    />
  );
}
function Room({
  host,
  change,
  retry,
}: {
  host: boolean;
  change: (value: boolean) => void;
  retry: () => void;
}) {
  const { t } = useTranslation();
  const game = useMatch((s) => s.game);

  const room = useRoom(host);
  const [diagnose, setDiagnose] = useState(false);
  const { state, inviting, modal, setModal, output } = room;
  const panel = state && !inviting;
  const lobby = (
    <RoomPanel
      room={room}
      join={() => change(false)}
      diagnose={() => setDiagnose(true)}
    />
  );
  return (
    <>
      {game && lobby}
      {!game && (
        <S.Scene>
          {panel ? (
            lobby
          ) : (
            <>
              <S.Art aria-hidden="true">
                <img src={cardBack} alt="" />
                <img src={cardBack} alt="" />
              </S.Art>
              <S.Content>
                <nav>
                  {inviting && (
                    <Button type="button" onClick={room.cancel}>
                      {copy(t, "lan.cancelInvite")}
                    </Button>
                  )}
                  {!inviting && (
                    <Button
                      type="button"
                      aria-pressed={host}
                      onClick={() => change(true)}
                    >
                      {copy(t, "lan.create")}
                    </Button>
                  )}
                  {(!state ||
                    state.seats.filter((s) => s.player !== null).length ===
                      1) && (
                    <Button
                      type="button"
                      aria-pressed={!host}
                      onClick={() => change(false)}
                    >
                      {copy(t, "lan.join")}
                    </Button>
                  )}
                </nav>
                <Exchange
                  room={room}
                  host={host}
                  retry={inviting ? room.invite : retry}
                />
                <footer>
                  {(room.status === "ready" ||
                    (!host && room.status === "waiting")) && (
                    <>
                      <Button
                        type="button"
                        onClick={() => setModal("transfer")}
                      >
                        <ButtonIcon icon={FileText} />
                        {copy(t, "lan.transfer")}
                      </Button>
                      {room.canOverride && (
                        <Button
                          type="button"
                          onClick={() => setModal("settings")}
                        >
                          <ButtonIcon icon={Settings2} />
                          {copy(t, "lan.settings")}
                        </Button>
                      )}
                    </>
                  )}
                  <Button type="button" onClick={() => setDiagnose(true)}>
                    <ButtonIcon icon={Activity} />
                    {copy(t, "lan.diagnostics")}
                  </Button>
                </footer>
              </S.Content>
            </>
          )}
        </S.Scene>
      )}
      {!game && diagnose && (
        <Diagnostics
          allowConnect={!host && room.status === "waiting"}
          room={room}
          close={() => setDiagnose(false)}
        />
      )}
      {!game &&
        !panel &&
        room.status !== "failed" &&
        modal &&
        (modal === "show" || modal === "scan" ? (
          <LanCode
            host={host}
            value={modal === "show" ? output : undefined}
            close={() => setModal(undefined)}
            onCode={room.scanned}
          />
        ) : (
          <Details key={modal} room={room} host={host} />
        ))}
    </>
  );
}
