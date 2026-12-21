import type { Tier } from "@/components/types";

export interface ChatQuota {
  tier: Tier;
  remaining: number;
  reset_at: string | null;
}

export type ChatEvent =
  | { type: "quota"; quota: ChatQuota; session_id: string; model: "nickbot-1.0-seed" }
  | { type: "delta"; text: string }
  | { type: "complete"; state: "complete"; latency_ms: number }
  | { type: "error"; error: string; message: string };

export function isChatQuota(value: unknown): value is ChatQuota {
  if (!value || typeof value !== "object") return false;
  const q = value as Record<string, unknown>;
  return (q.reset_at === null || typeof q.reset_at === "string") &&
    typeof q.remaining === "number" && Number.isInteger(q.remaining) &&
    (q.tier === "pro" ? q.remaining === -1 :
      q.tier === "free" && q.remaining >= 0 && q.remaining <= 15);
}

export function parseChatEvent(event: string, data: string): ChatEvent {
  const value: unknown = JSON.parse(data);
  if (!value || typeof value !== "object") throw new Error("Invalid stream event");
  const item = value as Record<string, unknown>;
  if (item.type !== event) throw new Error("Invalid stream event type");
  if (event === "quota" && isChatQuota(item.quota) &&
      typeof item.session_id === "string" && item.model === "nickbot-1.0-seed") {
    return { type: "quota", quota: item.quota, session_id: item.session_id, model: item.model };
  }
  if (event === "delta" && typeof item.text === "string") return { type: "delta", text: item.text };
  if (event === "complete" && item.state === "complete" &&
      typeof item.latency_ms === "number" && Number.isFinite(item.latency_ms) && item.latency_ms >= 0) {
    return { type: "complete", state: "complete", latency_ms: item.latency_ms };
  }
  if (event === "error" && typeof item.error === "string" && typeof item.message === "string") {
    return { type: "error", error: item.error, message: item.message };
  }
  throw new Error("Invalid stream event");
}
