import type { Tier } from "./types";

interface HeaderProps {
  tier: Tier;
  onToggleTier: () => void;
  onUpgrade: () => void;
}

export function Header({ tier, onToggleTier, onUpgrade }: HeaderProps) {
  return (
    <header className="nb-header">
      <div className="nb-header-inner">
        <h1 className="nb-wordmark nb-metallic-text">NickBot 1.0</h1>
        <div className="nb-header-actions">
          <button
            type="button"
            className={`nb-tier-pill ${tier === "pro" ? "nb-tier-pro nb-metallic-text" : ""}`}
            onClick={onToggleTier}
            aria-pressed={tier === "pro"}
            aria-label={`Preview ${tier === "free" ? "Pro" : "Free"} tier; current tier ${tier.toUpperCase()}`}
            title="Toggle local tier preview"
          >
            <span className="nb-tier-dot" aria-hidden="true" />
            {tier.toUpperCase()}
          </button>
          <button type="button" className="nb-upgrade-button" onClick={onUpgrade}>
            Upgrade ($10/mo)
          </button>
        </div>
      </div>
    </header>
  );
}
