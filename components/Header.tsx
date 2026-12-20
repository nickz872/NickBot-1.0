import type { Tier } from "./types";

interface HeaderProps {
  tier: Tier;
  onUpgrade: () => void;
  onSignOut: () => void;
  signingOut: boolean;
}

export function Header({ tier, onUpgrade, onSignOut, signingOut }: HeaderProps) {
  return (
    <header className="nb-header">
      <div className="nb-header-inner">
        <h1 className="nb-wordmark nb-metallic-text">NickBot 1.0</h1>
        <div className="nb-header-actions">
          <span
            className={`nb-tier-pill ${tier === "pro" ? "nb-tier-pro nb-metallic-text" : ""}`}
            aria-label={`Current plan: ${tier.toUpperCase()}`}
          >
            <span className="nb-tier-dot" aria-hidden="true" />
            {tier.toUpperCase()}
          </span>
          <button type="button" className="nb-upgrade-button" onClick={onUpgrade}>
            Upgrade ($10/mo)
          </button>
          <button type="button" className="nb-sign-out" onClick={onSignOut} disabled={signingOut}>
            {signingOut ? "Signing out…" : "Sign Out"}
          </button>
        </div>
      </div>
    </header>
  );
}
