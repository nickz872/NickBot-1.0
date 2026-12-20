import "server-only";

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

export async function generateReply({ message, maxTokens, history }: ReplyInput): Promise<ReplyResult> {
  const config = resolveProvider();
  if (config.provider === "mock") {
    await new Promise<void>((resolve) => setTimeout(resolve, MOCK_LATENCY_MS));
    return {
      reply: "[Development mock] I received your message. The authenticated chat and quota flow are working; live inference requires an Anthropic API key.",
      tokensUsed: 0,
      latencyMs: MOCK_LATENCY_MS,
      provider: "mock",
    };
  }

  const started = performance.now();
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
        stream: false,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new ProviderError("provider_unavailable");
  }

  if (!response.ok) throw new ProviderError("provider_unavailable");
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object") throw new ProviderError("invalid_response");
  const body = data as { content?: unknown; usage?: { output_tokens?: unknown } };
  if (!Array.isArray(body.content)) throw new ProviderError("invalid_response");

  const reply = body.content
    .filter((block): block is { type: "text"; text: string } =>
      !!block && typeof block === "object" && block.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n")
    .trim();
  const tokensUsed = body.usage?.output_tokens;
  if (!reply || typeof tokensUsed !== "number" || !Number.isInteger(tokensUsed) ||
      tokensUsed < 0 || tokensUsed > maxTokens) {
    throw new ProviderError("invalid_response");
  }
  return { reply, tokensUsed, latencyMs: Math.round(performance.now() - started), provider: "anthropic" };
}
