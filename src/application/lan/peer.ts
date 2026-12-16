import { z } from "zod";

import { tracePeer } from "./diagnostics";

const signal = z.strictObject({
  type: z.enum(["offer", "answer"]),
  sdp: z.string().max(32000),
});
export function validSignal(text: string, host: boolean) {
  if (text.length > 40000) return false;
  try {
    const remote = signal.parse(JSON.parse(text));
    return (
      remote.type === (host ? "answer" : "offer") &&
      remote.sdp.startsWith("v=0") &&
      remote.sdp.includes("m=application ")
    );
  } catch {
    return false;
  }
}
const protocol = "duel-v1";

// 仅替换本机生成的 host 候选地址，保留浏览器实际分配的端口及认证信息。
const localName =
  /^(a=candidate:\S+ \d+ udp \d+ )[\w.-]+\.local\.?(?= \d+ typ host\b)/gim;
const privateAddress = z
  .ipv4()
  .refine((ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));
export function validAddress(ip: string) {
  return privateAddress.safeParse(ip).success;
}
export function shareSignal(code: string, address: string) {
  if (!code) return { text: "", canOverride: false };
  const { type, sdp } = signal.parse(JSON.parse(code));
  const canOverride = sdp.search(localName) !== -1;
  if (!canOverride || !address.trim()) return { text: code, canOverride };
  const ip = privateAddress.safeParse(address.trim());
  if (!ip.success) return { text: "", canOverride };
  return {
    text: JSON.stringify({
      type,
      sdp: sdp.replace(localName, (_, prefix) => prefix + ip.data),
    }),
    canOverride,
  };
}
export type Failure =
  | "timeout"
  | "unreachable"
  | "disconnected"
  | "signalError"
  | "gatherError";

export function peer(
  host: boolean,
  opened: () => void,
  receive: (data: unknown) => void,
  failed: (reason: Failure) => void,
) {
  const pc = new RTCPeerConnection({ iceServers: [] });
  const trace = tracePeer(pc, host);
  let channel: RTCDataChannel | undefined;
  let closed = false;
  let connected = false;
  let grace: number | undefined;
  let timer: number | undefined;
  function close() {
    trace.freeze();
    closed = true;
    clearTimeout(timer);
    clearTimeout(grace);
    channel?.close();
    pc.close();
  }
  function fail(reason: Failure = connected ? "disconnected" : "unreachable") {
    if (closed) return;
    trace.record(reason);
    close();
    failed(reason);
  }
  function watch() {
    if (!closed && !connected)
      timer = window.setTimeout(() => fail("timeout"), host ? 30000 : 120000);
  }
  function attach(link: RTCDataChannel) {
    if (closed || channel || link.label !== protocol) {
      link.close();
      return;
    }
    channel = link;
    trace.attach(link);
    link.onopen = () => {
      trace.record("channel=open");
      connected = true;
      clearTimeout(timer);
      if (!closed) opened();
    };
    link.onclose = () => {
      trace.record("channel=closed");
      fail();
    };
    link.onerror = (event) => {
      trace.record(
        "channel error " +
          ("error" in event && event.error instanceof DOMException
            ? event.error.name
            : ""),
      );
      fail();
    };
    link.onmessage = ({ data }) => {
      if (closed) return;
      try {
        if (typeof data !== "string" || data.length > (host ? 16384 : 1000000))
          return fail();
        receive(JSON.parse(data));
      } catch {
        fail();
      }
    };
  }
  if (host) attach(pc.createDataChannel(protocol));
  else pc.ondatachannel = (e) => attach(e.channel);
  pc.onconnectionstatechange = () => {
    clearTimeout(grace);
    if (pc.connectionState === "disconnected")
      grace = window.setTimeout(() => fail(), 8000);
    if (["failed", "closed"].includes(pc.connectionState)) fail();
  };
  async function local() {
    trace.record("setLocalDescription");
    await pc.setLocalDescription();
    if (pc.iceGatheringState !== "complete")
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(reject, 12000);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === "complete") {
            clearTimeout(timeout);
            resolve();
          }
        };
      });
    if (closed || !pc.localDescription?.sdp.includes("a=candidate:"))
      throw new Error("ICE");
    return JSON.stringify(pc.localDescription);
  }
  async function accept(text: string) {
    const remote = signal.parse(JSON.parse(text));
    if (remote.type !== (host ? "answer" : "offer")) throw new Error("SDP");
    trace.record(`remote ${remote.type}`);
    await pc.setRemoteDescription(remote);
    if (host) {
      watch();
      return "";
    }
    const answer = await local();
    watch();
    return answer;
  }
  function send(message: unknown) {
    try {
      if (channel?.readyState !== "open") return fail();
      channel.send(JSON.stringify(message));
    } catch {
      fail();
    }
  }
  function observe<T>(operation: Promise<T>) {
    return operation.catch((error: unknown) => {
      trace.record(error instanceof Error ? error.name : "error");
      close();
      throw error;
    });
  }
  return {
    local: () => observe(local()),
    accept: (text: string) => observe(accept(text)),
    send,
    close,
    report: trace.report,
  };
}
