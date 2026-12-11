# wave 2.0

**Webster Actions, Visibility & Execution**

A focused social publishing workspace for generating channel-specific drafts, reviewing them, approving them, and tracking scheduled or published posts.

- Live: https://webster-wave.vercel.app
- Repository: https://github.com/vishaldudhal/webster-wave

## Product

- Three destinations: **Posts**, **Calendar**, and **Settings**
- One-screen post generator with a topic field and LinkedIn, Instagram, Facebook, and X channel chips
- Optional format, objective, schedule, instructions, links, and reference files under **Advanced options**
- One editable draft card per selected channel
- Per-channel approval followed by **Schedule** and **Published** workflow states
- Existing post detail drawer, notifications, search, filters, backup, restore, and responsive visual system
- Local browser storage with no account backend or external publishing connection

## Data migration

Schema 11 preserves social content and removes business-development activities, BD recurrences, BD templates, the daily briefing, and BD demo records. New browsers receive one social-post example only.

WAVE continues to use the original `growth30.planner.v1` local-storage key so the migration can run in place. Download a JSON backup from Settings before clearing browser data or moving to another device.

## Architecture

- `src/main.js` renders Posts, Calendar, Settings, the generator, draft review, and post details.
- `src/store.js` owns schema migration, local persistence, draft generation, workflow state, backup, and restore.
- `src/config.js` contains social channels, objectives, formats, and shared constants.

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
