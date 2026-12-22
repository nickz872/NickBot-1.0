import { getSupabaseConfig } from "@/lib/supabase/config";
import { LoginForm } from "@/components/LoginForm";
import { MetallicWordsBackground } from "@/components/MetallicWordsBackground";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ error?: string | string[] }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;

  return (
    <div className="nb-app bg-nb-canvas text-nb-primary font-sans">
      <header className="nb-header">
        <div className="nb-header-inner">
          <h1 className="nb-wordmark nb-metallic-text">NickBot 1.0</h1>
        </div>
      </header>
      <main className="nb-login-viewport">
        <MetallicWordsBackground />
        <LoginForm configured={!!getSupabaseConfig()} callbackFailed={error === "callback"} />
      </main>
    </div>
  );
}
