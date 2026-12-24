# Tasks 005 to 008: Grey Fog

Branch `feat/grey-fog`, from `main` (which has the theme). Order: 005, 008, 006, 007.
Approved in advance. No merge, deploy or push. No new packages. Tests first.
Status: built 2026-12-24, not merged or deployed.

## 005 Rename the app to "Grey Fog"
- One constant, `APP_NAME` in `packages/shared/src/butler/app.ts`. `index.html`, the manifest
  and `sw.js` hold a placeholder that a small Vite plugin fills in.
- The assistant stays "Butler". Messages where the assistant acts keep "Butler"; messages
  about the app say "Grey Fog".
- No code, Cloudflare, address, shortcut or LICENSE changes.

## 008 A living emblem
- A tiny event bus (`butler/pulse.ts`). Only the top emblem on screen reacts: voice screen,
  then the page's own emblem (Today, Chat, login), then the small one in the top bar.
- Events: app open, press, key (at most 8 a second), send, working, answer text, task added,
  task completed, failure.
- Chat gets a small emblem in its own row above the message box, with the state in words.
- Only `transform` and `opacity`. Nothing when the page is hidden or Reduce Motion is on.
- Replaces the THEME.md rules "small emblems never move" and "no looping animation" (fog drift).

## 006 Evening heads-up
- Our own schedule on the Agents SDK scheduler, not an automation row, so upstream lists,
  backups and tests are unchanged. A card on the Automations page sets the time or turns it off.
- Default on, 21:00 owner time. One push: tomorrow's tasks and overdue ones. Nothing if both
  are empty. The date it covered is saved with the notification, so it cannot repeat.
- If the alarm runs after midnight, it sends nothing: "tomorrow" would be wrong.

## 007 Talk to the star
- `POST /api/butler/voice`: signed-in session only, 2 MB, 6 a minute, counts toward the daily
  AI limit. Whisper large-v3-turbo. Audio and words are never stored or logged.
- Answers with Ask Butler's read-only logic.
- A full-screen overlay on Today: listening, thinking, speaking, errors, "Type instead".
- `_headers`: `microphone=(self)`, nothing else.

## Done when
Typecheck, lint and tests pass after each task, the installer builds, and phone screenshots of
login, Today, Listening and Speaking are in `docs/screenshots/007/`.

## As built
- Heartbeat: the old one did run in a phone-size browser, but the glow grew 3.5% at most
  and some gaps were 8 to 11 seconds. Now every 3 to 6 seconds, up to 14%.
- Typing, processor slowed 4 times (headless Chrome, 120 keys, two rounds): median key to paint
  13 to 15 ms with the glint, 11 to 13 ms without; 95th percentile 23 to 27 ms against 13 to 16 ms.
- Recordings are turned into 16 kHz mono WAV in the app, so every device sends one format.
- The voice screen shows the answer as text, without the design's separate task rows.
- The heads-up leaves out a task due later tonight: it is neither tomorrow's nor overdue yet.
