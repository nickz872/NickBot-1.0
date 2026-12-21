/** A bounded SSE decoder shared by the upstream adapter and the browser. */
export interface SSEFrame {
  event: string;
  data: string;
}

const MAX_EVENT_LENGTH = 256_000;

// Fetch streams have arbitrary byte boundaries (including inside UTF-8 and CRLF).
// This parser dispatches only complete SSE events, not individual network chunks.
export async function* readSSE(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<SSEFrame> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let event = "message";
  let data: string[] = [];
  let dataLength = 0;
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener("abort", abort, { once: true });

  function consumeLine(line: string): SSEFrame | undefined {
    if (line === "") {
      const frame = data.length > 0 ? { event, data: data.join("\n") } : undefined;
      event = "message";
      data = [];
      dataLength = 0;
      return frame;
    }
    if (line.startsWith(":")) return;
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value || "message";
    if (field === "data") {
      dataLength += value.length + 1;
      if (dataLength > MAX_EVENT_LENGTH) throw new Error("SSE event too large");
      data.push(value);
    }
  }

  try {
    while (true) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const { done, value } = await reader.read();
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      // Accept CR, LF and CRLF, including CRLF split across network reads.
      let start = 0;
      for (let i = 0; i < buffer.length; i++) {
        const ch = buffer[i];
        if (ch !== "\n" && ch !== "\r") continue;
        if (ch === "\r" && i === buffer.length - 1 && !done) break;
        if (i - start > MAX_EVENT_LENGTH) throw new Error("SSE line too large");
        const frame = consumeLine(buffer.slice(start, i));
        if (ch === "\r" && buffer[i + 1] === "\n") i++;
        start = i + 1;
        if (frame) yield frame;
      }
      buffer = buffer.slice(start);
      if (buffer.length > MAX_EVENT_LENGTH) throw new Error("SSE line too large");
      // Incomplete events at EOF must not be treated as a successful terminal event.
      if (done) break;
    }
  } finally {
    signal?.removeEventListener("abort", abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function encodeSSE(event: string, data: object): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}
