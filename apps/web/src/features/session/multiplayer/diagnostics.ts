import { z } from "zod";
import type {
  ClockShape,
  TimerHandle,
  TimersShape,
} from "../../../shared/runtime/services";

// 仅提取候选端点，避免将 ICE 凭据、指纹或整段信令写入日志。
const address = z.union([
  z.ipv4(),
  z.ipv6(),
  z.string().regex(/^[\w.-]+\.local\.?$/i),
]);
function endpoints(sdp?: string) {
  const entries = [];
  for (const line of sdp?.split(/\r?\n/) ?? []) {
    if (!line.startsWith("a=candidate:")) continue;
    const [, , protocol, , ip, port, , type] = line.split(/\s+/);
    if (
      !protocol ||
      !port ||
      !type ||
      !/^(udp|tcp)$/i.test(protocol) ||
      !/^\d{1,5}$/.test(port) ||
      !/^(host|srflx|prflx|relay)$/.test(type)
    )
      continue;
    const value = address.safeParse(ip).data ?? "?";
    entries.push(
      `${protocol} ${value.includes(":") ? `[${value}]` : value}:${port} ${type}`,
    );
  }
  return entries.join("\n") || "-";
}

export function tracePeer(
  pc: RTCPeerConnection,
  host: boolean,
  timers: TimersShape,
  clock: ClockShape,
) {
  const start = clock.now();
  const time = new Date(clock.now()).toISOString();
  const events: string[] = [];
  let frozen: string | undefined;
  let remote = "-";
  let pairs = "pending";
  let interval: TimerHandle | undefined;
  let channel: RTCDataChannel | undefined;
  const states = () =>
    [
      `signaling=${pc.signalingState}`,
      `gathering=${pc.iceGatheringState}`,
      `ICE=${pc.iceConnectionState}`,
      `peer=${pc.connectionState}`,
      `channel=${channel?.readyState ?? "-"}`,
    ] as const;
  function record(event: string) {
    if (frozen !== undefined) return;
    events.push(`+${((clock.now() - start) / 1000).toFixed(3)}s ${event}`);
    if (events.length > 100) events.shift();
  }
  async function collect() {
    try {
      const stats = await pc.getStats();
      const rows: string[] = [];
      stats.forEach((stat) => {
        if (stat.type !== "candidate-pair") return;
        const local = stats.get(stat.localCandidateId);
        const other = stats.get(stat.remoteCandidateId);
        rows.push(
          `${local?.candidateType ?? "?"}:${local?.port ?? "?"} -> ${other?.candidateType ?? "?"}:${other?.port ?? "?"} ${stat.state} requestsSent=${stat.requestsSent ?? "-"} requestsReceived=${stat.requestsReceived ?? "-"} responsesReceived=${stat.responsesReceived ?? "-"} responsesSent=${stat.responsesSent ?? "-"}`,
        );
      });
      if (rows.length) pairs = rows.join("\n");
      else if (pairs === "pending") pairs = "none";
    } catch {
      if (pairs === "pending") pairs = "unavailable";
    }
  }
  function stop() {
    interval?.cancel();
    if (frozen === undefined) void collect();
  }
  record("create");
  pc.addEventListener("signalingstatechange", () => record(states()[0]));
  pc.addEventListener("icegatheringstatechange", () => record(states()[1]));
  pc.addEventListener("iceconnectionstatechange", () => record(states()[2]));
  pc.addEventListener("connectionstatechange", () => record(states()[3]));
  pc.addEventListener("icecandidateerror", (e) =>
    record(`ICE error ${e.errorCode}`),
  );
  function report() {
    return (
      frozen ??
      [
        `${host ? "host" : "guest"} ${time}`,
        ...states(),
        "local SDP",
        endpoints(pc.localDescription?.sdp),
        "remote SDP",
        remote,
        ...events,
      ].join("\n")
    );
  }
  return {
    record,
    remote(sdp: string) {
      remote = endpoints(sdp);
    },
    sample() {
      void collect();
      interval = timers.setInterval(collect, 1000);
    },
    stop,
    report: () => `${report()}\nICE pairs (last sample)\n${pairs}`,
    attach(link: RTCDataChannel) {
      channel = link;
      record(states()[4]);
    },
    freeze() {
      stop();
      frozen = report();
    },
  };
}
