# wave 2.1

**Webster Actions, Visibility & Execution**

A focused social publishing workspace for generating channel-specific drafts, reviewing them, approving them, and tracking scheduled or published posts.

- Live: https://webster-wave.vercel.app
- Repository: https://github.com/vishaldudhal/webster-wave

## Product

- Four destinations: **Overview**, **Posts**, **Calendar**, and **Settings**
- Overview metrics, the next five scheduled posts, attention checks, and channel mix
- A validated two-part generator for the idea, channels, timing, instructions, links, and files
- Full per-channel review for captions, hashtags, links, and correctly sized asset sets
- Per-channel and bulk approval with hard scheduling gates for missing assets or approvals
- Search, filters, calendar count badges, backup, restore, and a responsive token-based visual system
- Local browser storage with no account backend or external publishing connection

## Data migration

Schema 12 preserves genuine social content and removes non-content records plus explicitly flagged demo and test posts. New browsers start with an empty workspace.

WAVE continues to use the original `growth30.planner.v1` local-storage key so the migration can run in place. Download a JSON backup from Settings before clearing browser data or moving to another device.

## Architecture

- `src/main.js` renders Overview, Posts, Calendar, Settings, the generator, asset review, and post details.
- `src/store.js` owns schema migration, local persistence, draft generation, workflow state, backup, and restore.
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
