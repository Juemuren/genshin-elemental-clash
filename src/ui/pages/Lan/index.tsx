import {
  Activity,
  ArrowLeft,
  Check,
  CircleQuestionMark,
  ClipboardPaste,
  Copy,
  FileText,
  LogIn,
  Plus,
  QrCode,
  ScanLine,
  Settings2,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import cardBack from "../../../../assets/card-back.svg";
import { validAddress } from "../../../application/lan/peer";
import { useMatch } from "../../../application/match";
import {
  Button,
  ButtonIcon,
  CloseButton,
  IconButton,
} from "../../components/Button";
import { copy } from "../../i18n";
import { LanCode } from "../LanCode";
import { MenuScene } from "../MainMenu";
import { useRoom } from "./hooks";
import { RoomPanel } from "./Lobby";
import * as S from "./styles";

const failureLabels = {
  timeout: "lanError.timeout",
  unreachable: "lanError.unreachable",
  disconnected: "lanError.disconnected",
  resolutionError: "lanError.resolutionError",
  signalError: "lanError.signalError",
  gatherError: "lanError.gatherError",
} as const;

type Session = ReturnType<typeof useRoom>;

function DialogHeader({
  title,
  hint,
  close,
}: {
  title: string;
  hint?: string;
  close: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <header>
        <strong>{title}</strong>
        {hint && (
          <IconButton
            type="button"
            icon={CircleQuestionMark}
            label={copy(t, "common.helpLabel", { label: title })}
            aria-expanded={expanded}
            aria-controls={id}
            onClick={() => setExpanded((value) => !value)}
          />
        )}
        <CloseButton label={copy(t, "common.close")} onClick={close} />
      </header>
      {hint && (
        <p hidden={!expanded} id={id}>
          {hint}
        </p>
      )}
    </>
  );
}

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
      aria-label={copy(t, "lanDiagnostics.title")}
    >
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
            feedback === "copied" ? "lan.copied" : "lanDiagnostics.selectLog",
          )}
        </p>
      )}
      <footer>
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
        ? "lanExchange.receiveAnswer"
        : "lanExchange.receiveOffer"
      : host
        ? "lanExchange.offer"
        : "lanExchange.answer",
  );
  const transfer = room.modal === "transfer";
  const title = transfer
    ? copy(t, "lanExchange.transfer")
    : settings
      ? copy(t, "lanSettings.title")
      : label;
  const hints = {
    manual: copy(t, "lanHelp.manualPaste"),
    text: copy(t, "lanHelp.manualCopy"),
    settings: room.canOverride ? copy(t, "lanHelp.addressHint") : undefined,
  };
  const hint =
    room.modal === "manual" ||
    room.modal === "text" ||
    room.modal === "settings"
      ? hints[room.modal]
      : undefined;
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
      <DialogHeader title={title} close={close} hint={hint} />
      {transfer ? (
        <>
          <p>{copy(t, "lanExchange.privacy")}</p>
          <S.Actions>
            {room.output && (
              <Button type="button" onClick={() => room.setModal("text")}>
                <Copy />
                {copy(t, "lanExchange.manualCopy")}
              </Button>
            )}
            {room.status === "ready" && (
              <Button type="button" onClick={room.openManual}>
                <ClipboardPaste />
                {copy(t, "lanExchange.manualPaste")}
              </Button>
            )}
          </S.Actions>
        </>
      ) : settings ? (
        <Settings room={room} ip={ip} change={setIp} close={close} />
      ) : (
        <>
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
            <p role="alert">{copy(t, "lanExchange.invalid")}</p>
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
            {copy(t, "lanSettings.address")}
            <input
              value={ip}
              maxLength={15}
              placeholder="192.168.1.20"
              autoComplete="off"
              onChange={(e) => change(e.target.value)}
            />
          </label>
          {!valid ? (
            <p role="alert">{copy(t, "lanSettings.badAddress")}</p>
          ) : (
            ip.trim() && <p>{copy(t, "lanSettings.shareAddress")}</p>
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
          {copy(t, "common.done")}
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
        <p role="alert">{copy(t, failureLabels[reason])}</p>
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
          host
            ? "lanExchange.invite"
            : waiting
              ? "lanExchange.returnCode"
              : "lanExchange.joinTitle",
        )}
      </h1>
      {output && (
        <S.Actions>
          <Button type="button" variant="primary" onClick={room.copyCode}>
            {copied ? <Check /> : <Copy />}
            {copy(
              t,
              copied
                ? "lan.copied"
                : host
                  ? "lanExchange.copyOffer"
                  : "lanExchange.copyAnswer",
            )}
          </Button>
          <Button type="button" onClick={() => setModal("show")}>
            <QrCode />
            {copy(t, "lanExchange.qr")}
          </Button>
        </S.Actions>
      )}
      {host && <h2>{copy(t, "lanExchange.receiveAnswer")}</h2>}
      {ready && (
        <S.Actions>
          <Button
            type="button"
            variant={host ? undefined : "primary"}
            onClick={room.pasteCode}
          >
            <ClipboardPaste />
            {copy(
              t,
              host ? "lanExchange.pasteReply" : "lanExchange.pasteInvite",
            )}
          </Button>
          <Button type="button" onClick={() => setModal("scan")}>
            <ScanLine />
            {copy(t, "lanExchange.scan")}
          </Button>
        </S.Actions>
      )}
    </motion.div>
  );
}

type Screen = "entry" | "host" | "guest";
export function Lan({
  screen,
  change,
}: {
  screen: Screen;
  change: (s: Screen) => void;
}) {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  if (screen === "entry")
    return (
      <MenuScene>
        <h1>{copy(t, "lan.title")}</h1>
        <S.Entry>
          <motion.button
            type="button"
            whileHover={{ x: 6 }}
            onClick={() => change("host")}
          >
            <ButtonIcon icon={Plus} size="menu" />
            {copy(t, "lan.create")}
          </motion.button>
          <motion.button
            data-secondary
            type="button"
            whileHover={{ x: 6 }}
            onClick={() => change("guest")}
          >
            <ButtonIcon icon={LogIn} size="menu" />
            {copy(t, "lan.join")}
          </motion.button>
        </S.Entry>
      </MenuScene>
    );
  return (
    <Room
      key={screen + attempt}
      host={screen === "host"}
      back={() => change("entry")}
      retry={() => setAttempt((n) => n + 1)}
    />
  );
}
function Room({
  host,
  back,
  retry,
}: {
  host: boolean;
  back: () => void;
  retry: () => void;
}) {
  const { t } = useTranslation();
  const game = useMatch((s) => s.game);

  const room = useRoom(host);
  const [diagnose, setDiagnose] = useState(false);
  const { state, inviting, modal, setModal, output } = room;
  const panel = state && !inviting;
  const lobby = (
    <RoomPanel room={room} back={back} diagnose={() => setDiagnose(true)} />
  );
  return (
    <>
      {panel
        ? lobby
        : !game && (
            <S.Scene>
              <S.Art aria-hidden="true">
                <img src={cardBack} alt="" />
                <img src={cardBack} alt="" />
              </S.Art>
              <S.Content>
                <nav>
                  <Button type="button" onClick={inviting ? room.cancel : back}>
                    <ButtonIcon icon={ArrowLeft} />
                    {copy(t, inviting ? "lanRoom.cancelInvite" : "common.back")}
                  </Button>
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
                        {copy(t, "lanExchange.transfer")}
                      </Button>
                      {room.canOverride && (
                        <Button
                          type="button"
                          onClick={() => setModal("settings")}
                        >
                          <ButtonIcon icon={Settings2} />
                          {copy(t, "lanSettings.title")}
                        </Button>
                      )}
                    </>
                  )}
                  <Button type="button" onClick={() => setDiagnose(true)}>
                    <ButtonIcon icon={Activity} />
                    {copy(t, "lanDiagnostics.title")}
                  </Button>
                </footer>
              </S.Content>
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
