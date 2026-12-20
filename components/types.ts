export type Tier = "free" | "pro";
export type OrbState = "idle" | "thinking" | "streaming";

export interface ChatMessage {
  role: "user" | "nickbot";
  text: string;
  id: number;
}
