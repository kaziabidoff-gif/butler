# Architecture

One cloud brain and thin clients. Full research and sources are in the blueprint document. This file says what is true now.

## Parts

```text
iPhone / Mac clients                       Cloudflare
  Siri + Shortcuts  ------ HTTPS ------>   Worker (apps/agent)
  Installed web app <----- Web Push -----    Durable Object, SQLite (one per user)
  Swift app (later)                          butler/ gateway, router, reader, bridges, brief
                                            Workers AI, Cron trigger, Email Routing
Mac (only when awake)
  claude -p, agy -p, tmux, Accessibility  <--- run by the Mac helper or GitHub Actions
```

- **Worker and Durable Object.** Talorys fork. Holds memory, tasks, approvals and the audit log.
- **Web app.** Installed to the Home Screen. Shows chat, tasks and approvals. Receives encrypted Web Push.
- **Shortcuts.** Capture and read-outs. See `SHORTCUTS.md`.
- **Mac helper.** Starts coding agents and reads their output. Runs only when asked.

## Main flows

1. **Capture.** Shortcut posts flat JSON with a per-shortcut token to the `ios_shortcuts` event source. The agent stores a task or note.
2. **Morning brief.** A Cron trigger runs once a day, builds the brief, sends a push. The client reads it aloud. No polling.
3. **Mail to tasks.** Forwarded course mail reaches Cloudflare Email Routing. The isolated reader extracts fields only: course, title, due date, sender, message id. The user approves each task.
4. **Approval.** Any risky action becomes a pending approval. A push shows Allow and Deny. Each Allow covers that one action.
5. **Coding agent run.** The user asks. The gateway shows the exact command. After approval the run starts through the first route that works (see below). Output returns as untrusted data.

## Action gateway

Every action has a risk level. Read-only runs freely. Sending, deleting, buying, deploying and editing important records need approval. The gateway logs each request, decision and result. There is no always-allow.

## Model routing

| Job | Model | Notes |
| --- | --- | --- |
| Everyday and private | Workers AI | Free allowance, no key |
| Heavy public research | Gemini free tier | Public data only |
| Heavy job with private data | Gemini free tier | Only after the user taps Allow for that task. Show what will be sent. Warn that free-tier content may be used by Google |
| Better thinking, by choice | Claude Haiku, Sonnet for hard jobs | Paid API credit, switched by setting |
| Speech to text | Workers AI Whisper, Groq backup | Test on the user's own voice |

The router reads a public or private label on every job. Email-derived text is private. The label is enforced in code, not in prompts.

## Security model

- Per-device keys. Each shortcut has its own revocable token with minimal access.
- The email reader is isolated and has no tools.
- Email bodies are encrypted when stored (AES-GCM, key in a Worker secret). The model still reads plain text, so this is not end-to-end.
- External agent output and web content are untrusted. Never executed.
- The audit log records every action request.

## Coding-agent control, in order

1. Headless command or API: `claude -p`, `agy -p` through a pseudo-terminal wrapper, Cursor cloud API. GitHub Actions can run `claude -p` with the Mac off.
2. Agent Client Protocol where an agent supports it.
3. tmux `send-keys` and `capture-pane` for running sessions.
4. Accessibility screen control, only for GUI chat apps, last resort, approval every time.

## Offline

- The Mac keeps a small local copy of open tasks and the next 14 days of deadlines.
- Approved tasks are mirrored into Apple Reminders so alerts fire offline on both devices. iOS keeps 64 pending local notifications per app.
- Shortcuts can read today's reminders aloud with no network.
- The web app has no offline cache yet. A later task extends the service worker.
- Requests that need AI queue until the network returns.

## Stack

TypeScript, Cloudflare Workers and Agents SDK, Durable Object SQLite, Biome, Vitest, Playwright. Web: Talorys web app with a service worker. Apple: Shortcuts, Reminders through EventKit later, SwiftUI later.

## Limits to remember

Workers free: 100,000 requests a day. Durable Object SQLite: 5 GB and 100,000 row writes a day. Workers AI: 10,000 neurons a day, shared by chat and speech. Google OAuth in testing mode expires tokens in 7 days. Free-signed iPhone apps expire in 7 days and cannot use push or iCloud.
