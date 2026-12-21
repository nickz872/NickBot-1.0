import type { OrbState, Tier } from "./types";

interface AmbientOrbProps {
  state?: OrbState;
  tier?: Tier;
}

export function AmbientOrb({ state = "idle", tier = "free" }: AmbientOrbProps) {
  return (
    <div className="nb-orb-dock" aria-label={`NickBot state: ${state}`}>
      <div className="nb-orb-stage" data-state={state} data-tier={tier} aria-hidden="true">
        <div className="nb-orb-halo" />
        <div className="nb-orb-ring nb-orb-ring-outer" />
        <div className="nb-orb-ring nb-orb-ring-inner" />
        <div className="nb-orb" />
      </div>
      <div className="nb-core-status" data-state={state} role="status">
        <span className="nb-status-dot" aria-hidden="true" />
        <span>{state}</span>
      </div>
    </div>
  );
}
