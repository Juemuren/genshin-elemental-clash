import { useCallback, useEffect, useRef, useState } from "react";

import { type Failure, shareSignal, validSignal } from "./peer";
import { createRoom } from "./room";

import type { Operation, Snapshot } from "./table";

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
  const [state, setState] = useState<Snapshot>();
  const [inviting, setInviting] = useState(false);
  const generation = useRef(0);
  function cancel() {
    generation.current++;
    room.current?.cancel();
    setInviting(false);
    setModal(undefined);
    setOutput("");
    setStatus("ready");
  }
  const invite = useCallback(() => {
    const current = room.current;
    if (!current) return;
    const token = ++generation.current;
    setInviting(true);
    setOutput("");
    setCopied(false);
    setModal(undefined);
    setStatus("preparing");
    current.offer().then(
      (code) => {
        if (token !== generation.current) return;
        setOutput(code);
        setStatus("ready");
      },
      () => {
        if (token !== generation.current) return;
        setReason("gatherError");
        setStatus("failed");
      },
    );
  }, []);
  const [modal, setModal] = useState<
    "show" | "scan" | "settings" | "manual" | "text" | "transfer"
  >();
  const [invalid, setInvalid] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const lifetime = new AbortController();
    let active = true;
    let lastId = 0;
    function fail(reason: Failure) {
      if (active) {
        if (!host || reason === "resolutionError") {
          setState(undefined);
          setInviting(false);
        }
        generation.current++;
        setModal(undefined);
        setReason(reason);
        setStatus("failed");
      }
    }
    async function setup() {
      const current = await createRoom(
        host,
        (snapshot) => {
          if (!active) return;
          setState(snapshot);
          const newest = Math.max(...snapshot.seats.map((s) => s.player ?? 0));
          if (!host || !snapshot.available || newest > lastId) {
            generation.current++;
            setModal(undefined);
            setInviting(false);
            setStatus("ready");
            setOutput("");
            if (host && snapshot.available && newest > lastId) invite();
          }
          lastId = Math.max(newest, lastId);
        },
        fail,
        undefined,
        lifetime.signal,
      );
      if (!active) {
        current.close();
        return;
      }
      room.current = current;
      setStatus("ready");
    }
    setup().catch(() => fail("gatherError"));
    return () => {
      active = false;
      generation.current++;
      lifetime.abort();
      room.current = undefined;
    };
  }, [host, invite]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copyCode() {
    const token = generation.current;
    try {
      await navigator.clipboard.writeText(output);
      if (token === generation.current) setCopied(true);
    } catch {
      if (token !== generation.current) return;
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
      const token = generation.current;
      try {
        const answer = await current.accept(text);
        if (room.current !== current || token !== generation.current) return;
        if (answer) {
          setOutput(answer);
          if (scanned) setModal("show");
        }
        setStatus((previous) => (previous === "failed" ? previous : "waiting"));
      } catch {
        if (room.current !== current || token !== generation.current) return;
        setReason("signalError");
        setStatus("failed");
      }
    },
    [host, status],
  );
  async function pasteCode() {
    const token = generation.current;
    try {
      const text = await navigator.clipboard.readText();

      if (token === generation.current) await accept(text);
    } catch {
      if (token !== generation.current) return;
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
    state,
    invite,
    cancel,
    inviting,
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
    send: (op: Operation) => state && room.current?.send(state, op),
  };
}

export { validAddress } from "./peer";
export { modes, sizes } from "./table";
