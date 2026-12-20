import { useCallback, useEffect, useRef, useState } from "react";

import {
  type Failure,
  shareSignal,
  validSignal,
} from "../../../application/lan/peer";
import { createRoom } from "../../../application/lan/room";

// 普通局域网 HTTP 页面可能没有 Clipboard API。
function legacyCopy(text: string) {
  const field = document.createElement("textarea");
  field.value = text;
  const previous = document.activeElement;
  try {
    document.body.append(field);
    field.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    if (previous instanceof HTMLElement) previous.focus();
  }
}
export function useRoom(host: boolean) {
  const room = useRef<Awaited<ReturnType<typeof createRoom>> | undefined>(
    undefined,
  );

  const [code, setOutput] = useState("");
  const [address, setAddress] = useState("");
  const { text: output, canOverride } = shareSignal(code, address);
  const [reason, setReason] = useState<Failure>("gatherError");

  const [status, setStatus] = useState<
    "preparing" | "ready" | "working" | "waiting" | "failed"
  >("preparing");
  const [choices, setChoices] = useState<string[]>();
  const [modal, setModal] = useState<
    "show" | "scan" | "settings" | "manual" | "text" | "transfer"
  >();
  const [invalid, setInvalid] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    function fail(reason: Failure) {
      if (active) {
        setReason(reason);
        setStatus("failed");
      }
    }
    async function setup() {
      const current = await createRoom(
        host,
        (names) => {
          if (active) setChoices(names);
        },
        fail,
      );
      if (!active) {
        current.close();
        return;
      }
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
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
    } catch {
      if (legacyCopy(output)) setCopied(true);
      else setModal("text");
    }
  }
  const accept = useCallback(
    async (text: string, scanned = false) => {
      const current = room.current;
      if (!current || status !== "ready") return;

      if (!validSignal(text, host)) {
        setModal("manual");
        setInvalid(true);
        return;
      }

      setInvalid(false);
      setModal(undefined);
      setStatus("working");
      try {
        const answer = await current.accept(text);
        if (room.current !== current) return;
        if (answer) {
          setOutput(answer);
          if (scanned) setModal("show");
        }
        setStatus((previous) => (previous === "failed" ? previous : "waiting"));
      } catch {
        if (room.current !== current) return;
        setReason("signalError");
        setStatus("failed");
      }
    },
    [host, status],
  );
  async function pasteCode() {
    try {
      const text = await navigator.clipboard.readText();

      await accept(text);
    } catch {
      setInvalid(false);
      setModal("manual");
    }
  }
  const scanned = useCallback(
    (text: string) => {
      void accept(text, true);
    },
    [accept],
  );
  return {
    connect: () => {
      setModal(undefined);
      setStatus("working");
      void room.current?.connect();
    },
    report: () => room.current?.report() ?? (host ? "host" : "guest"),
    status,
    reason,
    choices,
    modal,
    setModal,
    openManual: () => {
      setInvalid(false);
      setModal("manual");
    },
    invalid,
    output,
    canOverride: canOverride || (!host && !code),
    address: code && !canOverride ? "" : address,
    updateAddress: (value: string) => {
      setAddress(value);
      setCopied(false);
    },
    copied,
    copyCode,
    pasteCode,
    scanned,
    accept,
    pick: (name: string) => room.current?.pick(name),
  };
}
