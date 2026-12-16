// QR 字节模式用 UTF-8 计量。普通信令保留原文，较长的仅在扫码传输时压缩。
const prefix = "LAN:";
const capacity = 2953;
export async function encodeQr(text: string) {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length <= 900) return text;
  try {
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new CompressionStream("deflate"));
    const data = new Uint8Array(await new Response(stream).arrayBuffer());
    if (data.length <= capacity) {
      const compact = prefix + btoa(String.fromCharCode(...data));
      if (compact.length <= capacity && compact.length < bytes.length)
        return compact;
    }
  } catch {
    // 不支持压缩时仍可显示能装入一张码的原文。
  }
  return bytes.length <= capacity ? text : "";
}
export async function decodeQr(text: string) {
  if (!text.startsWith(prefix)) return text;
  const bytes = Uint8Array.from(atob(text.slice(prefix.length)), (char) =>
    char.charCodeAt(0),
  );
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
    .getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let result = "",
    size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return result + decoder.decode();
      size += value.byteLength;
      if (size > 40000) throw new Error("SDP size");
      result += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}
