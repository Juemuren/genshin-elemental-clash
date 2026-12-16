import { z } from "zod";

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

export function tracePeer(pc: RTCPeerConnection, host: boolean) {
  const start = performance.now();
  const time = new Date().toISOString();
  const events: string[] = [];
  let frozen: string | undefined;
  let channel: RTCDataChannel | undefined;
  const states = () => [
    `signaling=${pc.signalingState}`,
    `gathering=${pc.iceGatheringState}`,
    `ICE=${pc.iceConnectionState}`,
    `peer=${pc.connectionState}`,
    `channel=${channel?.readyState ?? "-"}`,
  ];
  function record(event: string) {
    if (frozen !== undefined) return;
    events.push(
      `+${((performance.now() - start) / 1000).toFixed(3)}s ${event}`,
    );
    if (events.length > 100) events.shift();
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
        endpoints(pc.remoteDescription?.sdp),
        ...events,
      ].join("\n")
    );
  }
  return {
    record,
    report,
    attach(link: RTCDataChannel) {
      channel = link;
      record(states()[4]);
    },
    freeze() {
      frozen = report();
    },
  };
}
