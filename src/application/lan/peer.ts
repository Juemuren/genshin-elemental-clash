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

export function peer(
  host: boolean,
  opened: () => void,
  receive: (data: unknown) => void,
  failed: () => void,
) {
  const pc = new RTCPeerConnection({ iceServers: [] });
  let channel: RTCDataChannel | undefined;
  let closed = false;
  let timer: number | undefined;
  function close() {
    closed = true;
    clearTimeout(timer);
    channel?.close();
    pc.close();
  }
  function fail() {
    if (closed) return;
    close();
    failed();
  }
  function watch() {
    timer = window.setTimeout(fail, 30000);
  }
  function attach(link: RTCDataChannel) {
    if (closed || channel || link.label !== protocol) {
      link.close();
      return;
    }
    channel = link;
    link.onopen = () => {
      clearTimeout(timer);
      if (!closed) opened();
    };
    link.onclose = link.onerror = fail;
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
    if (["failed", "disconnected", "closed"].includes(pc.connectionState))
      fail();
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
    return local();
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
