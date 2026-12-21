export type Tier = "free" | "pro";
export type OrbState = "idle" | "thinking" | "responding" | "stopped" | "error";

export interface ChatMessage {
  role: "user" | "nickbot";
  text: string;
  id: number;
  status?: string;
}
