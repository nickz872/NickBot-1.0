# NickBot 1.0 — Milestone 1

A standalone Next.js App Router, Tailwind CSS and TypeScript **UI-only** prototype.

## Run

Use Node.js 20+ and npm:

```sh
npm install
npx tsc --noEmit
npm run build
npm run dev
```

Open http://localhost:3000. Click the tier pill to preview Free and Pro locally. The Send action adds a local message to the preview and displays a notice; no model is called and no quota is consumed. Open Upgrade to compare tiers and select the CTA to see the billing-placeholder notice. Close the dialog via the close button, Escape or backdrop.

The orb supports idle, thinking and streaming props; the chat intentionally stays idle because Milestone 1 has no response-generation implementation. The layout uses dynamic viewport height and safe-area padding.

## Scope

No authentication, database, network API routes, payment integration, checkout, webhooks, live inference, or credentials. The pricing, tier and quota are not actual entitlements. Reload resets all preview state.

## Acceptance

- Test Free/Pro toggle, sample messages and local send.
- Open/close the upgrade dialog and click its CTA; no payment starts.
- Verify desktop and iPhone Safari layout, scroll behavior, and console.
- Run the two commands above before accepting this milestone.

### Verification status in the creation environment

- Dependency installation: blocked by HTTP 403 from the npm registry.
- `npx tsc --noEmit`: attempted, not completed (TypeScript unavailable).
- `npm run build`: attempted, not completed (Next.js unavailable).
- Browser runtime/console and iPhone Safari: not verified; the app could not be started and the local Chromium executable was unavailable.
- Static source inspection confirmed no AI/payment/database/auth SDKs, secret files, API routes, or network calls were introduced.

Install dependencies in an environment with npm registry access and rerun all acceptance checks. Do not unlock Milestone 2 until they pass.
