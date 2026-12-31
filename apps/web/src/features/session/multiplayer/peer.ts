import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { z } from "zod";
import {
  type ClockShape,
  liveClock,
  liveClockService,
  liveRandom,
  liveTimers,
  liveTimersService,
  type TimerHandle,
  type TimersShape,
} from "../../../shared/runtime/services";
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
const protocol = "room-v3";

// 只处理本机 UDP host 候选。IPv6、TCP 和中继候选保持原样。
const localCandidate =
  /^a=candidate:\S+( \d+ udp )(\d+) ([\w.-]+\.local\.?|(?:\d{1,3}\.){3}\d{1,3})( (\d+) typ host\b[^\r\n]*)/gim;
const privateAddress = z
  .ipv4()
  .refine((ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));
export function validAddress(ip: string) {
  return privateAddress.safeParse(ip).success;
}
export function shareSignal(code: string, address: string) {
  if (!code) return { text: "", canOverride: false };
  const { type, sdp } = signal.parse(JSON.parse(code));
  const canOverride = sdp.search(localCandidate) !== -1;
  if (!canOverride || !address.trim()) return { text: code, canOverride };
  const ip = privateAddress.safeParse(address.trim());
  if (!ip.success) return { text: "", canOverride };
  const ports = new Set<string>();
  for (const [, , , value, , port] of sdp.matchAll(localCandidate)) {
    if (!value || !port) continue;
    if (value === ip.data || value.toLowerCase().includes(".local"))
      ports.add(port);
  }
  const shared = sdp.replace(
    localCandidate,
    (line, transport, priority, value, suffix, port) => {
      if (value.toLowerCase().includes(".local"))
        return line.replace(` ${value} `, ` ${ip.data} `);
      if (ports.has(port)) return line;
      // 手机可能只公布移动网络地址。保留原路径，另试同端口的热点地址。
      ports.add(port);
      const alternative = Math.max(1, Number(priority) - 256);
      return `${line}${sdp.includes("\r\n") ? "\r\n" : "\n"}a=candidate:lan${port}${transport}${alternative} ${ip.data}${suffix}`;
    },
  );
  return {
    text: JSON.stringify({ type, sdp: shared }),
    canOverride,
  };
}
export type Failure =
  | "timeout"
  | "unreachable"
  | "disconnected"
  | "resolutionError"
  | "signalError"
  | "gatherError";

export type PeerLink = {
  local(): Promise<string>;
  accept(text: string): Promise<string>;
  send(message: unknown): void;
  close(): void;
  connect(): Promise<void>;
  report(): string;
};
export interface PeerHandlers {
  opened(): void;
  receive(data: unknown): void;
  failed(reason: Failure): void;
}
export class Network extends Context.Service<
  Network,
  {
    open(host: boolean, handlers: PeerHandlers): Effect.Effect<PeerLink>;
  }
>()("clash/Network") {}

function openPeer(
  timers: TimersShape,
  clock: ClockShape,
  host: boolean,
  opened: () => void,
  receive: (data: unknown) => void,
  failed: (reason: Failure) => void,
): PeerLink {
  const pc = new RTCPeerConnection({ iceServers: [] });
  const trace = tracePeer(pc, host, timers, clock);
  let channel: RTCDataChannel | undefined;
  let closed = false;
  let connected = false;
  let pending: string[] = [];
  let grace: TimerHandle | undefined;
  let timer: TimerHandle | undefined;
  function close() {
    trace.freeze();
    closed = true;
    timer?.cancel();
    grace?.cancel();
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
    if (closed || connected || timer !== undefined) return;
    trace.sample();
    timer = timers.setTimeout(() => fail("timeout"), 30000);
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
      trace.stop();
      timer?.cancel();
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
  pc.addEventListener("iceconnectionstatechange", () => {
    if (pc.iceConnectionState === "checking") watch();
  });
  pc.onconnectionstatechange = () => {
    grace?.cancel();
    if (pc.connectionState === "disconnected")
      grace = timers.setTimeout(() => fail(), 8000);
    if (["failed", "closed"].includes(pc.connectionState)) fail();
  };
  async function local() {
    trace.record("setLocalDescription");
    await pc.setLocalDescription();
    if (pc.iceGatheringState !== "complete")
      await new Promise<void>((resolve, reject) => {
        const timeout = timers.setTimeout(
          () => reject(new Error("ICE")),
          12000,
        );
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === "complete") {
            timeout.cancel();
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
    trace.remote(remote.sdp);
    // 单个 DataChannel 媒体段。客人先协商凭据，等房主导入回信再由入站检查发现路径。
    if (!host) {
      pending = remote.sdp.match(/^a=candidate:[^\r\n]+/gm) ?? [];
      remote.sdp = remote.sdp.replace(
        /^a=(?:candidate:[^\r\n]*|end-of-candidates)\r?\n?/gm,
        "",
      );
      trace.record(`deferred=${pending.length}`);
    }
    await pc.setRemoteDescription(remote);
    if (host) {
      watch();
      return "";
    }
    return local();
  }
  async function connect() {
    if (host || closed || connected || !pending.length) return;
    trace.record("guest checks");
    watch();
    const candidates = pending;
    pending = [];
    const results = await Promise.allSettled(
      candidates.map((line) =>
        pc.addIceCandidate({ candidate: line.slice(2), sdpMLineIndex: 0 }),
      ),
    );
    if (results.every((result) => result.status === "rejected") && !connected)
      fail("signalError");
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
    connect,
    report: trace.report,
  };
}
export const liveNetwork = Layer.succeed(Network, {
  open: (host, handlers) =>
    Effect.sync(() =>
      openPeer(
        liveTimersService,
        liveClockService,
        host,
        handlers.opened,
        handlers.receive,
        handlers.failed,
      ),
    ),
});
export const livePeerServices = Layer.mergeAll(
  liveNetwork,
  liveTimers,
  liveClock,
  liveRandom,
);
