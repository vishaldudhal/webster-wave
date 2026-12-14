# wave 2.4

**Webster Actions, Visibility & Execution**

A focused social publishing workspace for generating channel-specific drafts, reviewing them, approving them, and tracking scheduled or published posts.

- Live: https://webster-wave.vercel.app
- Repository: https://github.com/vishaldudhal/webster-wave

## Product

- Four destinations: **Overview**, **Posts**, **Calendar**, and **Settings**
- Clickable Overview metrics, upcoming posts, attention checks, and channel mix
- A validated two-part generator with channel-specific formats, timing, timezone, instructions, links, and files
- A dedicated compact editing workspace with channel previews, carousel navigation, and one Assets tab
- Independent caption and creative regeneration, per-channel approval and scheduling, and asset deletion
- A detailed publishing calendar, compact filters, brand guidelines, notifications, backup, and restore
- Local browser storage for posts and preferences, plus an encrypted server-only credential vault
- AI generation through the configured default OpenAI or Gemini provider
- Channel credential management for Instagram, Facebook, X, LinkedIn and Blog

## Data migration

Schema 15 preserves genuine social content while removing any legacy integration values from browser storage. New browsers start with an empty workspace.

WAVE continues to use the original `growth30.planner.v1` local-storage key so the migration can run in place. Download a JSON backup from Settings before clearing browser data or moving to another device.

## Architecture

- `src/main.js` renders Overview, Posts, Calendar, Settings, the generator, and the dedicated post editor.
- `src/store.js` owns schema migration, local persistence, brand-aware platform generation, workflow state, backup, and restore.
- `src/config.js` contains social channels and shared constants.
- `src/social.css` defines the shared colour, spacing, type, control, card, and responsive system.
- `api/integrations.js` manages server-only credentials and returns only status and last-four metadata.
- `api/generate.js` uses the saved default AI provider without exposing its key to the browser.

## Server configuration

Create a dedicated WAVE Supabase project, apply the migration under `supabase/migrations`, and configure the server-only variables listed in `.env.example`. Credential records are AES-256-GCM encrypted before storage and scoped to an HttpOnly, SameSite browser vault cookie. The credentials table has RLS enabled with no browser-access policy. Do not use a `VITE_` prefix for any secret.

The production environment requires `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WAVE_INTEGRATION_ENCRYPTION_KEY`, `WAVE_SESSION_SECRET`, and `WAVE_ALLOWED_ORIGIN`.

## Local development

```bash
npm install
npm run dev
```

## Verification

```bash
npm run build
npm run test:api
npm run test:e2e
```
