# NickBot 1.0 — Milestones 1 and 2

Next.js App Router, Tailwind CSS and TypeScript. Milestone 2 preserves the Milestone 1 chat UI and adds email magic-link authentication and read-only server-side entitlements. Live model calls and billing are not implemented.

## Local setup

Use Node.js 22+ and npm:

```sh
npm install
cp .env.example .env.local
npx tsc --noEmit
npm run build
npm run dev
```

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` (or your hosting environment). The latter must be a public Supabase anon or publishable key, never a service-role or secret key. Do not commit actual values.

Open http://localhost:3000. Without configuration, the login screen displays a setup notice and the send-link action is disabled.

## Supabase setup (manual; no live database changes made)

1. Select or create the intended NickBot Supabase project. Inspect its schema first; the initial migration intentionally will not overwrite an existing profiles table or trigger.
2. Review and apply `supabase/migrations/0001_nickbot_profiles.sql` to that project only. It creates the profiles table, explicit read-only client permissions, ownership RLS, and a trigger for new accounts. Existing Auth users are not automatically backfilled.
3. Enable email sign-in. Set the Site URL to your application origin and allow the exact callbacks, including `http://localhost:3000/auth/callback` and your deployment's `https://YOUR_DOMAIN/auth/callback`.
4. Use the standard magic-link/confirmation email with the ConfirmationURL variable for code exchange; open the email in the same browser that requested the link (PKCE). If your project already uses a token-hash email template, the same callback also accepts `?token_hash={{ .TokenHash }}&type=email` on your configured application callback. No email template was modified by this milestone.

## Acceptance tests

- Unconfigured `/app` redirects to `/login` with a setup notice; no unhandled error.
- Configured unauthenticated `/app` redirects to `/login`; while authenticated `/login` redirects to `/app`.
- Submit an invalid email, a valid email, and test a 429 response (respect provider rate limits).
- Open a valid link in the requesting browser; the callback exchanges the code for a cookie session and redirects to `/app`. Invalid or expired links show the callback error on `/login`.
- A new account has its own Free profile and 15 remaining messages. Using separate test user sessions, SELECT cannot reveal another profile and client INSERT/UPDATE/DELETE are denied.
- A trusted administrator may set test profile fields to check server-rendered quota and active/trialing Pro badge. Canceled/past-due Pro defaults to Free; unavailable profiles display a notice and unknown quota. No client can promote itself.
- Sign Out ends the current session and returns to `/login`. Reloading the protected route remains blocked.
- Confirm the previous sample chat, orb, input dock and UI-only upgrade modal still work. Sending a local preview does not consume quota.
- Check desktop and iPhone Safari console and viewport layout.

The schema migration does not implement consumption, quota reset scheduling, payment processing, billing webhooks or live AI responses.

## Verification status

Milestone 1's dependency installation was blocked by the npm registry, so its compile/build and browser tests remain pending. Milestone 2 must also pass typecheck, build, and the live authentication/RLS acceptance tests before being marked verified.

Current Milestone 2 verification attempt: npm installation returned HTTP 403, `npx tsc --noEmit` could not obtain TypeScript, and `npm run build` could not find Next.js. A dependency lockfile could not be generated. Static inspection passed for the migration's client privileges, ownership policy, unchanged Milestone 1 CSS/components, environment template, and absence of Stripe/LLM SDKs or calls. No live Supabase project was modified or tested.
