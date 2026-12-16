import { z } from "zod";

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
  let channel: RTCDataChannel | undefined;
  let closed = false;
  let connected = false;
  let grace: number | undefined;
  let timer: number | undefined;
  function close() {
    closed = true;
    clearTimeout(timer);
    clearTimeout(grace);
    channel?.close();
    pc.close();
  }
  function fail(reason: Failure = connected ? "disconnected" : "unreachable") {
    if (closed) return;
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
    link.onopen = () => {
      connected = true;
      clearTimeout(timer);
      if (!closed) opened();
    };
    link.onclose = link.onerror = () => fail();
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
  return { local, accept, send, close };
}
