import styled from "@emotion/styled";
import { ClipboardPaste, Copy, LogOut, QrCode, ScanLine } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type Failure,
  shareSignal,
  validSignal,
} from "../../application/lan/peer";
import { createRoom } from "../../application/lan/room";
import { useMatch } from "../../application/match";
import { Button, ButtonIcon, IconButton } from "../components/Button";
import { copy } from "../i18n";
import { LanCode } from "./LanCode";

const Header = styled.header({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "0 24px",
  background: "var(--header)",
  color: "var(--accent)",
  button: { background: "transparent", border: 0 },
});
const Panel = styled.section({
  padding: "24px 5% 28px",
  display: "flex",
  flexDirection: "column",
  gap: 22,
  minHeight: 0,
  nav: { display: "flex", borderBottom: "1px solid var(--border)", gap: 30 },
  "nav button": {
    border: 0,
    borderRadius: 0,
    background: "transparent",
    fontSize: 22,
    padding: "12px 4px",
    color: "var(--text-muted)",
    borderBottom: "3px solid transparent",
  },
  "nav button[aria-pressed=true]": {
    color: "var(--accent)",
    borderColor: "var(--accent)",
  },
  label: { display: "flex", gap: 12, alignItems: "center", fontSize: 15 },
  input: {
    padding: "8px 12px",
    font: "inherit",
    background: "var(--control)",
    border: "1px solid var(--control-border)",
    color: "var(--text)",
    borderRadius: 6,
    width: 170,
  },
  "p,h2": { margin: 0 },
  article: {
    display: "grid",
    gridTemplateColumns: "repeat(2,minmax(0,1fr))",
    gap: "4%",
    flex: 1,
    minHeight: 0,
  },
  "article section": {
    display: "grid",
    gridTemplateRows: "auto 1fr 48px",
    gap: 16,
    minHeight: 0,
  },
  h2: { fontSize: 20, display: "flex", alignItems: "center", gap: 12 },
  "h2 span": {
    fontSize: 16,
    color: "var(--accent)",
    fontVariantNumeric: "tabular-nums",
  },
  textarea: {
    width: "100%",
    height: "100%",
    minHeight: 0,
    resize: "none",
    borderRadius: 8,
    background: "var(--control)",
    border: "1px solid var(--control-border)",
    color: "var(--text)",
    padding: 18,
    font: "15px/1.65 monospace",
    overflowWrap: "anywhere",
  },
  "textarea::placeholder": { color: "var(--text-muted)" },
  footer: {
    display: "flex",
    gap: 12,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  "footer button": { minWidth: 112 },
  "[role=alert]": { color: "var(--accent)" },
  aside: {
    display: "grid",
    gridTemplateColumns: "repeat(4,1fr)",
    gap: 18,
    marginBlock: "auto",
  },
  "aside button": { paddingBlock: 48, fontSize: 22 },
});
type Props = { exit: () => void };
export function Lan({ exit }: Props) {
  const [host, setHost] = useState(true);
  const [attempt, setAttempt] = useState(0);
  return (
    <Room
      key={String(host) + attempt}
      host={host}
      change={setHost}
      retry={() => setAttempt((n) => n + 1)}
      exit={exit}
    />
  );
}
function Room({
  host,
  change,
  retry,
  exit,
}: Props & {
  host: boolean;
  change: (value: boolean) => void;
  retry: () => void;
}) {
  const { t } = useTranslation();
  const game = useMatch((s) => s.game);
  const busy = useMatch((s) => s.busy);
  const room = useRef<ReturnType<typeof createRoom> | undefined>(undefined);
  const incomingField = useRef<HTMLTextAreaElement>(null);
  const [manual, setManual] = useState(false);
  const out = useRef<HTMLTextAreaElement>(null);
  const [code, setOutput] = useState("");
  const [address, setAddress] = useState("");
  const { text: output, canOverride } = shareSignal(code, address);
  const [reason, setReason] = useState<Failure>("gatherError");
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<
    "preparing" | "ready" | "working" | "waiting" | "failed"
  >("preparing");
  const [choices, setChoices] = useState<string[]>();
  const [modal, setModal] = useState<"show" | "scan">();
  const [invalid, setInvalid] = useState(false);
  const [copied, setCopied] = useState<"done" | "manual">();
  useEffect(() => {
    let active = true;
    function fail(reason: Failure) {
      if (active) {
        setReason(reason);
        setStatus("failed");
      }
    }
    async function setup() {
      const current = createRoom(
        host,
        (names) => {
          if (active) setChoices(names);
        },
        fail,
      );
      room.current = current;
      const code = host ? await current.offer() : "";
      if (active) {
        setOutput(code);
        setStatus("ready");
      }
    }
    setup().catch(() => fail("gatherError"));
    return () => {
      active = false;
      room.current?.close();
      room.current = undefined;
    };
  }, [host]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(output);
      setCopied("done");
    } catch {
      out.current?.select();
      setCopied(document.execCommand("copy") ? "done" : "manual");
    }
  }
  const accept = useCallback(
    async (text: string, scanned = false) => {
      const current = room.current;
      if (!current || status !== "ready") return;
      setManual(false);
      setModal(undefined);
      if (!validSignal(text, host)) {
        setInvalid(true);
        return;
      }
      setInput(text);
      setInvalid(false);
      setStatus("working");
      try {
        const answer = await current.accept(text);
        if (room.current !== current) return;
        if (answer) {
          setOutput(answer);
          if (scanned && answer.length < 2000) setModal("show");
        }
        setStatus((previous) => (previous === "failed" ? previous : "waiting"));
      } catch {
        setReason("signalError");
        setStatus("failed");
      }
    },
    [host, status],
  );
  async function pasteCode() {
    try {
      const text = await navigator.clipboard.readText();
      setInput(text);
      await accept(text);
    } catch {
      setInvalid(false);
      setManual(true);
      incomingField.current?.focus();
      incomingField.current?.select();
    }
  }
  const scanned = useCallback(
    (text: string) => {
      void accept(text, true);
    },
    [accept],
  );
  const ready = status === "ready";
  const failed = status === "failed";
  const outgoing = copy(t, host ? "lan.offer" : "lan.answer");
  const incoming = copy(t, host ? "lan.receiveAnswer" : "lan.receiveOffer");
  const send = (
    <section key="send">
      <h2>
        <span>{host ? "01" : "02"}</span>
        {outgoing}
      </h2>
      <textarea
        ref={out}
        readOnly
        aria-label={outgoing}
        value={output}
        placeholder={copy(
          t,
          code
            ? "lan.badAddress"
            : host || status === "working"
              ? "lan.working"
              : "lan.empty",
        )}
        onFocus={(e) => e.target.select()}
      />
      <footer>
        {copied === "manual" && <p role="status">{copy(t, "lan.manual")}</p>}
        <Button
          type="button"
          disabled={!output || output.length >= 2000}
          onClick={() => setModal("show")}
        >
          <ButtonIcon icon={QrCode} />
          {copy(t, "lan.qr")}
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!output}
          onClick={copyCode}
        >
          <ButtonIcon icon={Copy} />
          {copy(t, copied === "done" ? "lan.copied" : "lan.copy")}
        </Button>
      </footer>
    </section>
  );
  const receive = (
    <section key="receive">
      <h2>
        <span>{host ? "02" : "01"}</span>
        {incoming}
      </h2>
      <textarea
        ref={incomingField}
        value={input}
        aria-label={incoming}
        placeholder={copy(t, host ? "lan.pasteAnswer" : "lan.pasteOffer")}
        readOnly={!ready}
        spellCheck={false}
        onChange={(e) => {
          const value = e.target.value;
          setInput(value);
          setManual(false);
          if (value.trim()) void accept(value);
          else setInvalid(false);
        }}
      />
      <footer>
        {manual && <p role="status">{copy(t, "lan.manualPaste")}</p>}
        {invalid && <p role="alert">{copy(t, "lan.invalid")}</p>}
        <Button
          type="button"
          disabled={!ready}
          onClick={() => setModal("scan")}
        >
          <ButtonIcon icon={ScanLine} />
          {copy(t, "lan.scan")}
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!ready}
          onClick={pasteCode}
        >
          <ButtonIcon icon={ClipboardPaste} />
          {copy(t, "lan.paste")}
        </Button>
      </footer>
    </section>
  );
  return (
    <>
      <Header>
        <strong>
          {copy(t, "lan.title")} · {copy(t, "lan.duel")}
        </strong>
        {busy && copy(t, "lan.pending")}
        <IconButton
          type="button"
          icon={LogOut}
          label={copy(t, "lan.leave")}
          onClick={() => {
            if (game && !game.result && !window.confirm(copy(t, "lan.confirm")))
              return;
            exit();
          }}
        />
      </Header>
      {!game && (
        <Panel>
          {choices && !failed ? (
            <>
              <h2>{copy(t, choices.length ? "lan.pick" : "lan.wait")}</h2>
              <aside>
                {choices.map((name) => (
                  <Button
                    type="button"
                    key={name}
                    onClick={() => room.current?.pick(name)}
                  >
                    {name}
                  </Button>
                ))}
              </aside>
            </>
          ) : (
            <>
              <nav>
                <Button
                  type="button"
                  aria-pressed={host}
                  onClick={() => change(true)}
                >
                  {copy(t, "lan.create")}
                </Button>
                <Button
                  type="button"
                  aria-pressed={!host}
                  onClick={() => change(false)}
                >
                  {copy(t, "lan.join")}
                </Button>
              </nav>
              {failed ? (
                <>
                  <p role="alert">{copy(t, `lan.${reason}`)}</p>
                  <footer>
                    <Button type="button" onClick={retry}>
                      {copy(t, "lan.retry")}
                    </Button>
                  </footer>
                </>
              ) : (
                <>
                  <p role="status">
                    {copy(
                      t,
                      status === "waiting"
                        ? host
                          ? "lan.connecting"
                          : "lan.waitHost"
                        : host
                          ? "lan.hostHint"
                          : "lan.guestHint",
                    )}
                  </p>
                  <article>{host ? [send, receive] : [receive, send]}</article>
                  {canOverride && (!host || ready) ? (
                    <label>
                      {copy(t, "lan.address")}
                      <input
                        value={address}
                        maxLength={15}
                        placeholder="192.168.1.20"
                        autoComplete="off"
                        onChange={(e) => {
                          setAddress(e.target.value);
                          setCopied(undefined);
                        }}
                      />
                      {!output ? (
                        <span role="alert">{copy(t, "lan.badAddress")}</span>
                      ) : (
                        <p>
                          {copy(
                            t,
                            address.trim()
                              ? "lan.shareAddress"
                              : "lan.addressHint",
                          )}
                        </p>
                      )}
                    </label>
                  ) : (
                    <p>{copy(t, "lan.hint")}</p>
                  )}
                  {status === "waiting" && !host && (
                    <footer>
                      <Button type="button" onClick={retry}>
                        {copy(t, "lan.retry")}
                      </Button>
                    </footer>
                  )}
                  {modal && (
                    <LanCode
                      host={host}
                      value={modal === "show" ? output : undefined}
                      close={() => setModal(undefined)}
                      scan={() => setModal("scan")}
                      onCode={scanned}
                    />
                  )}
                </>
              )}
            </>
          )}
        </Panel>
      )}
    </>
  );
}
