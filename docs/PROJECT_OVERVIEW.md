# Project overview

## What it is

A personal AI butler, like Alfred for Batman. It remembers the user, tracks assignments, emails and to-dos, reminds them by push and by voice, drives their coding agents from the Mac, and asks before anything important.

## Who it is for

One person: a BRAC University student who codes with Claude Code, Cursor and Antigravity and also uses the ChatGPT and Claude desktop apps. One user means no accounts, no teams, no multi-tenant design.

## Goals

1. Works with the MacBook closed. The brain, memory, mail and reminders run on Cloudflare.
2. Reachable from iPhone and Mac with almost no new app code: Siri, Shortcuts, an installed web app.
3. Turns course emails into tasks the user approves, and speaks a morning brief.
4. Starts and reads coding-agent runs.
5. Light tasks work offline.
6. Near zero cost per month. Free tiers first, paid models only by choice.
7. Secure by design. Nothing that sends, deletes, buys or deploys happens without approval.

## Non-goals

- No local language models and no always-on agents on the Mac.
- No replacing FlowAI. It is optional, and can become a client later.
- No native iPhone app in version one. That needs the paid Apple program for push and iCloud.
- No unlimited free inference. Free tiers have limits and can change.
- No sharing with other users.

## Constraints

- MacBook Air M1: light, no heavy Docker, no continuous polling.
- Cloudflare free plan limits apply. See `BUTLER_ARCHITECTURE.md`.
- Gemini free tier content may be used by Google, so it only sees public data unless the user allows one task.
- Bangla speech recognition is untested on the user's voice.

## Version one means

- A Shortcut or Siri phrase adds a task or note to the Butler.
- A morning brief arrives as a push alert and can be read aloud.
- The user approves or denies actions from the phone.
- Everyday chat works on a free model, with a switch for a paid one.

Everything else is in `ROADMAP.md`.
