# Task 004: Butler theme

Status: built on `feat/butler-theme`. Not merged or deployed. "Changes at approval" overrides the plan below.
Design: `../butler-theme` (`THEME.md`, `screens/`, `life.js`, `assets/`). Read only.

## Goal
The app looks and reads like Butler. Every page and feature keeps working.

## Changes at approval
- Dark is the default on every device. Light and System stay in Settings, with a plain light version.
- Errors and delete buttons lose red but keep an icon and clear words. Every delete asks first, including six that did not.
- Today's greeting, star and next deadline fit on the first phone screen.
- No package besides Geist.

## Approach
New code and assets go in `apps/web/src/butler/`. It overrides the colour tokens, so most of the 30 or so components that use them need no edit. Upstream files are touched only where markup or words must change.

## Look
- Tokens, font sizes and button shapes from `THEME.md`.
- **Brass:** star, glow, main buttons, next deadline, current tab. Links use the text colour with an underline.
- **Crimson:** overdue tasks only, with the word "Overdue". Errors, delete buttons, urgent priority and failed states lose red; they keep their icon and words. Warnings and success become neutral too.
- **Font:** add `@fontsource-variable/geist`, so the font is bundled without downloading files by hand. It adds font files and CSS, no script.
- **Assets:** copy `emblem.svg`, `fog.webp` and `grain.png` into `src/butler/assets`; replace the four icons in `public/`.

## Screens
| Screen | Change |
| --- | --- |
| Today | "The fog bows, Mr. Fool.", large star, "Touch the star to ask", next deadline. The whole current dashboard stays, below this |
| Chat | "Ask." with a small still emblem. Empty chat greets Mr. Fool; suggestions stay |
| Tasks | "Your will." Same tabs, filters and buttons; rows restyled. No "Add a task by voice" button |
| Login | Emblem, "Speak the word.", "Enter". Show password and the forgot-password help stay |
| Approvals | Cards restyled: brass Allow, outlined Deny, same warnings and preview. No new full-screen step |
| Notes, Projects, Memory, Automations, Events, Settings | Colours, type and buttons only; plain titles |

Phone bar: Today, Tasks, Chat, More, as designed. Notes moves into More. Search, notifications and settings stay at the top. The Mac sidebar stays.

The short theme lines are English in every language. Errors, dates and permissions stay as they are.

## The star
Tapping it opens Chat with the text box focused. iOS may refuse to raise the keyboard; only a test on the phone will tell. No Listening screen.

## Motion
`life.js` ported to TypeScript, with three states:
- **Idle:** still glow, uneven heartbeat.
- **Waiting for a reply:** a large emblem in the message area with the moving arc, until the first text arrives, then one flare. The small header emblem stays still.
- **Reply arriving and after:** still.

Listening and speaking wait for voice. It stops when the page is hidden, and Reduce Motion stops everything. Only `transform` and `opacity` move; no SVG filters or animation library.

## Name
- "Mr. Fool": one constant in `packages/shared/src/butler/owner.ts`, used by the web app and by `butler/ask/speech.ts`.
- "Talorys" to "Butler": one replacement where translations are read (all five languages) and where server error messages are shown, instead of about 270 edited lines. Titles, manifest, notifications and backup file names are changed directly.
- Kept: `LICENSE`, package names, storage keys, environment variables, the About page's GitHub link.

## Upstream files to change
| File | Why |
| --- | --- |
| `packages/shared/src/index.ts` | export the constant |
| `apps/web/index.html`, `public/manifest.webmanifest`, `public/sw.js` | name, theme colour, Home Screen name, notification fallback |
| `public/favicon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | icons |
| `apps/web/package.json`, `package-lock.json` | font package |
| `src/main.tsx` | load the theme styles |
| `src/components/Logo.tsx`, `AppShell.tsx`, `ApprovalCard.tsx`, `ui/index.tsx` | emblem, tabs, buttons |
| `src/pages/LoginPage.tsx`, `TodayPage.tsx`, `ChatPage.tsx`, `TasksPage.tsx`, `ProjectsPage.tsx` | screen layouts, "Overdue" wording and colour |
| `src/lib/i18n/core.ts`, `errors.ts`, `src/hooks/pageTitle.ts` | name replacement |
| `src/components/BackupDownload.tsx` | downloaded file names |
| `src/pages/SettingsPage.tsx`, `components/McpServersCard.tsx` | commands shown on screen |
| `apps/agent/src/mcp/oauth.ts` | name shown on a connected service's consent page |
| `apps/web/test/push.test.ts`, `undo-task.test.ts` | three expected messages that name the app |

`docs/decisions/0010` records these.

## Commands shown in the app
Login, Settings and MCP show `npx create-talorys@latest ...`. Running the update one would replace Butler with upstream. They become the commands for our fork (`docs/BUTLER_DEPLOY.md`), which still contain `create-talorys` as a folder name.

## Steps
1. Branch `feat/butler-theme`, decision 0010.
2. Failing tests: name replacement, next deadline, motion states (hidden page, Reduce Motion).
3. Tokens, font, assets, icons.
4. Name and constant.
5. Screens, then motion.
6. Typecheck, lint, all tests, build.
7. Screenshots at 390×844 and 1440×900: the local build in Chrome, with a throwaway server giving sample data. No password or real data.
8. YOU: approve, then merge and deploy with `docs/BUTLER_DEPLOY.md`.
9. YOU: remove Butler from the Home Screen and add it again for the new icon, then sign in and turn notifications on again.

## Risks
- Upstream updates will conflict in the files above, mostly the page layouts.
- Without red, a delete button looks less alarming. Confirmations stay.

## Differences from the design
- A top bar (name, search, notifications, settings) and, in Chat, the conversation bar stay above each screen.
- Today keeps the whole dashboard below the first screen.
- Tasks keeps its tabs, quick add, search and card list. There is no "Add a task by voice" button.
- Chat shows a time greeting and suggestions; replies are not set as large headlines, and the message box reads "Ask Butler anything…".
- Approval is a card inside Chat, not a full screen.
- The line under the star reads "Touch the star to ask".
- Listening and speaking screens are not built.
