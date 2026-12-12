# wave 2.3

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
- Local browser storage with no account backend or external publishing connection

## Data migration

Schema 14 preserves genuine social content and adds brand-guideline, format, notification, and integration defaults without replacing saved posts. New browsers start with an empty workspace.

WAVE continues to use the original `growth30.planner.v1` local-storage key so the migration can run in place. Download a JSON backup from Settings before clearing browser data or moving to another device.

## Architecture

- `src/main.js` renders Overview, Posts, Calendar, Settings, the generator, and the dedicated post editor.
- `src/store.js` owns schema migration, local persistence, brand-aware platform generation, workflow state, backup, and restore.
- `src/config.js` contains social channels and shared constants.
- `src/social.css` defines the shared colour, spacing, type, control, card, and responsive system.

## Local development

```bash
npm install
npm run dev
```

## Verification

```bash
npm run build
npm run test:e2e
```
