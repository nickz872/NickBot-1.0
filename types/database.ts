/** Types for the NickBot 1.0 Milestone 3 PostgreSQL contract. */
export type Tier = "free" | "pro";
export type SubscriptionStatus = "active" | "trialing" | "past_due" | "canceled";
export type MessageRole = "user" | "assistant";

export type Profile = {
  id: string;
  email: string | null;
  tier: Tier;
  subscription_status: SubscriptionStatus;
  daily_messages_used: number;
  quota_reset_at: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  created_at: string;
  updated_at: string;
};

export type Message = {
  id: string;
  user_id: string;
  session_id: string;
  role: MessageRole;
  content: string;
  tokens_used: number;
  created_at: string;
};

export type QuotaResult =
  | { allowed: true; tier: "free"; remaining: number; max_tokens: 512 }
  | { allowed: true; tier: "pro"; remaining: -1; max_tokens: 2048 }
  | { allowed: false; tier: "free"; remaining: 0; reset_at: string };

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Pick<Profile, "id"> & Partial<Omit<Profile, "id">>;
        Update: Partial<Profile>;
        Relationships: [];
      };
      messages: {
        Row: Message;
        Insert: Pick<Message, "user_id" | "session_id" | "role" | "content"> &
          Partial<Pick<Message, "id" | "tokens_used" | "created_at">>;
        Update: Partial<Message>;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      consume_daily_quota: {
        Args: { target_user_id: string };
        Returns: QuotaResult;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
