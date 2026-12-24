# 0011: Upstream edits for Grey Fog (tasks 005 to 008)

Status: Accepted
Date: 2026-12-24

## Context
The rename, the living emblem, the evening heads-up and the voice screen need small hooks in
upstream Talorys files. Our logic stays in `butler/` folders.

## Decision
We edit these upstream files:
- Name: `index.html`, `manifest.webmanifest`, `sw.js`, `vite.config.ts`, `lib/i18n/core.ts`,
  `AppShell.tsx`, `hooks/pageTitle.ts`, `LoginPage.tsx`, `mcp/oauth.ts`, `shared/src/index.ts`.
- Emblem: `lib/api.ts` (reports requests and chat events), `main.tsx`, `ChatPage.tsx`,
  `TodayPage.tsx`, `AppShell.tsx`.
- Heads-up and voice: `api/app.ts` (mounts `butlerRoutes`), `AutomationsPage.tsx`,
  `TodayPage.tsx`, `public/_headers` (`microphone=(self)` only).
- Tests: `push.test.ts` and `undo-task.test.ts` expect the new name. Nothing else changed in them.

Two new files sit outside `butler/` folders because the tools require it:
`apps/web/app-name.plugin.ts` (build config) and `apps/web/public/butler-pcm.js` (audio worklet,
served from the site root).

We also set aside two rules in the design's THEME.md, at the owner's request: small emblems now
move, and the fog drifts on a loop. "Only one emblem moves" still holds.

## Consequences
Upstream merges may conflict in these files. `apps/web/test/butler/` covers the name, the headers
and the emblem.

Task 015b adds one more: `packages/create-talorys/src/verify.ts` checks the page title against `APP_NAME`.
