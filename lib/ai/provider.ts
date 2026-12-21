import "server-only";
import { readSSE } from "@/lib/streaming/sse";

export type HistoryTurn = { role: "user" | "assistant"; content: string };
export type ReplyInput = { message: string; maxTokens: 512 | 2048; history: HistoryTurn[] };
export type ReplyResult = { reply: string; tokensUsed: number; latencyMs: number; provider: string };

const SYSTEM_PROMPT = [
  "You are NickBot 1.0, a grounded, concise, sharp and helpful conversational assistant.",
  "Respond clearly, accurately and practically. Acknowledge uncertainty rather than inventing facts.",
  "Your identity reflects a minimalist obsidian and polychromatic metallic design.",
  "Do not claim access to tools, personal information or capabilities you do not have.",
].join(" ");

const ACTIVE_DEFAULT_MODEL = "claude-sonnet-4-6";
const RETIRED_ALIAS = "claude-3-5-sonnet-latest";
const MOCK_LATENCY_MS = 180;

type ProviderConfig =
  | { provider: "anthropic"; key: string; model: string }
  | { provider: "mock" };

export class ProviderError extends Error {
  constructor(public readonly code: "not_configured" | "provider_unavailable" | "invalid_response") {
    super(code);
    this.name = "ProviderError";
  }
}

function resolveProvider(): ProviderConfig {
  const provider = process.env.AI_PROVIDER?.trim().toLowerCase() || "anthropic";
  const nonProduction = process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test" ||
    process.env.VERCEL_ENV === "preview";
  const key = process.env.ANTHROPIC_API_KEY?.trim();

  if (provider === "mock" && nonProduction) return { provider: "mock" };
  if (provider !== "anthropic") throw new ProviderError("not_configured");
  if (!key) {
    if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") return { provider: "mock" };
    throw new ProviderError("not_configured");
  }

  const requested = process.env.ANTHROPIC_MODEL?.trim() || ACTIVE_DEFAULT_MODEL;
  return { provider: "anthropic", key, model: requested === RETIRED_ALIAS ? ACTIVE_DEFAULT_MODEL : requested };
}

/** Confirm configuration before consuming a user's daily allowance. */
export function assertProviderConfigured(): void {
  resolveProvider();
}

function normalizeMessages(history: HistoryTurn[], message: string): HistoryTurn[] {
  const messages: HistoryTurn[] = [];
  for (const turn of [...history, { role: "user" as const, content: message }]) {
    if (!turn.content.trim()) continue;
    if (messages.length === 0 && turn.role === "assistant") continue;
    const last = messages[messages.length - 1];
    if (last?.role === turn.role) last.content += "\n\n" + turn.content;
    else messages.push({ role: turn.role, content: turn.content });
  }
  return messages;
}

/** Returns only after Anthropic's terminal message_stop and valid usage. */
export async function streamReply(
  { message, maxTokens, history }: ReplyInput,
  signal: AbortSignal,
  onDelta: (text: string) => void,
): Promise<ReplyResult> {
  const config = resolveProvider();
  const started = performance.now();
  const abortIfNeeded = () => {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  };
  abortIfNeeded();

  if (config.provider === "mock") {
    const parts = ["[Development mock] ", "I received your message. ", "The authenticated chat and quota flow are working; ",
      "live inference requires an Anthropic API key."];
    let reply = "";
    for (const part of parts) {
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => { clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); };
        const timer = setTimeout(() => { signal.removeEventListener("abort", onAbort); resolve(); }, MOCK_LATENCY_MS);
        signal.addEventListener("abort", onAbort, { once: true });
        if (signal.aborted) { signal.removeEventListener("abort", onAbort); onAbort(); }
      });
      abortIfNeeded();
      reply += part;
      onDelta(part);
    }
    return { reply, tokensUsed: 0, latencyMs: Math.round(performance.now() - started), provider: "mock" };
  }

  // The request signal cancels fetch and the reader; the timeout also covers a
  // stalled body and leaves time for cleanup within the route's 60s maximum.
  const upstreamSignal = AbortSignal.any([signal, AbortSignal.timeout(45_000)]);
  let response: Response;
  try {
    response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": config.key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: maxTokens,
        system: SYSTEM_PROMPT,
        messages: normalizeMessages(history, message),
        stream: true,
      }),
      cache: "no-store",
      signal: upstreamSignal,
    });
  } catch {
    abortIfNeeded();
    throw new ProviderError("provider_unavailable");
  }

  if (!response.ok || !response.body ||
      !response.headers.get("content-type")?.includes("text/event-stream")) {
    await response.body?.cancel().catch(() => {});
    throw new ProviderError("provider_unavailable");
  }

  let reply = "";
  let tokensUsed: number | undefined;
  let stopped = false;
  try {
    for await (const frame of readSSE(response.body, upstreamSignal)) {
      abortIfNeeded();
      const event = JSON.parse(frame.data);
      if (!event || typeof event !== "object" || event.type !== frame.event) {
        throw new ProviderError("invalid_response");
      }
      if (event.type === "error") throw new ProviderError("provider_unavailable");
      // Ignore non-text blocks, ping and future event types.
      const text = event.type === "content_block_delta" && event.delta?.type === "text_delta"
        ? event.delta.text
        : event.type === "content_block_start" && event.content_block?.type === "text"
          ? event.content_block.text : undefined;
      if (typeof text === "string" && text.length) {
        reply += text;
        onDelta(text);
      }
      if (event.type === "message_delta" && event.usage?.output_tokens !== undefined) {
        tokensUsed = event.usage.output_tokens;
      }
      if (event.type === "message_stop") {
        stopped = true;
        break;
      }
    }
  } catch (error) {
    abortIfNeeded();
    if (error instanceof ProviderError) throw error;
    throw new ProviderError("provider_unavailable");
  }

  abortIfNeeded();
  if (!stopped || !reply.trim() || typeof tokensUsed !== "number" ||
      !Number.isInteger(tokensUsed) || tokensUsed < 0 || tokensUsed > maxTokens) {
    throw new ProviderError("invalid_response");
  }
  return {
    reply, tokensUsed, latencyMs: Math.round(performance.now() - started), provider: "anthropic",
  };
}
