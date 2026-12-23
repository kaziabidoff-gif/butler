# Task 003: Ask Butler

Status: plan proposed, not approved. No code until the user approves it.
Read first: `docs/SHORTCUTS.md`, `docs/BUTLER_ARCHITECTURE.md`, decision 0008.

## Goal
Say "Hey Siri, Ask Butler", ask a question, and hear the answer. Asking can never change anything.

## What the code does today
- Chat (`/api/chat`) needs a signed-in browser and has tools that write. Access tokens cannot reach it (`remote/allowlist.ts`).
- A `read` access token (`tal_`) can GET tasks, notes, memories and automations. It cannot ask a question.
- An event token (`tev_`) works for one source and can only post events (`events/authentication.ts`).
- The scheduled AI run (`runScheduledPrompt`) offers read tools and `notify_owner`, reads notes and memories, and allows 6 runs a day by default.
- `AIProvider.generate` makes a model call with no tools.

## Options

| | How | For | Against |
| --- | --- | --- | --- |
| A | Shortcut GETs `/api/tasks` with a read token and words the answer itself | No agent code | The token on the phone reads tasks, notes and memories. No free questions |
| B | Shortcut uses chat | Full assistant | Chat can write. A dictated or planted sentence could change data. Rejected |
| C | New Butler route that calls the scheduled AI run | Can search notes and memories | Not strictly read-only, small daily limit, much more data in reach |
| D | New Butler route. Code reads the open tasks; the model, if needed, gets them as text and has **no tools** | Nothing can be written. Token reaches only this route | Answers about tasks and deadlines only, at first |

**Recommended: D.** It is read-only because no write exists on that path, not because a prompt says so.

## Design
- **Route:** `POST /api/butler/ask/<sourceId>`, body `{"question": "..."}`. Handled by overriding `onRequest` in `butler/agent.ts`, so no further upstream file changes.
- **Token:** a second event source, "Ask Butler", with its own revocable token. The route accepts only an enabled iOS Shortcuts source whose allowed event types are exactly `butler.ask`. The "Butler Note" token is refused.
- **Data:** open tasks (title, due date, priority), at most 50, soonest first. No notes, memories or conversations.
- **Answers without AI:** what is due today, tomorrow, this week, and what is overdue. Same answer every time.
- **Other questions:** Workers AI, no tools, data marked private and as data rather than instructions, 20 second limit. It counts against the daily AI limit.
- **Reply:** plain text, short enough to speak. Errors are plain sentences too.
- **Limits:** question up to 500 characters, 2 KiB body, 10 questions a minute, throttling of bad tokens. Questions and answers are not logged or stored.

## Shortcut
Dictate Text, Get Contents of URL (POST, `Authorization: Bearer <token>`, JSON field `question`), Speak Text. It only reads, so it needs no confirmation step (`SHORTCUTS.md` rule 4).

## Risks
- Anyone who can say "Ask Butler" to the phone may hear your tasks. Check whether Siri runs it while locked, and turn that off if it matters.
- A stolen token exposes open task titles until the credential is rotated.
- Task titles can come from outside (webhooks). With no tools, the worst case is a wrong spoken answer.
- The model can misread dates. Due-date questions therefore do not use it.

## Steps
Each code step starts with a failing test.
1. Write `docs/decisions/0009-ask-route-uses-event-token.md`: this lets one kind of event token read.
2. `butler/ask/answer.ts`: the four date questions from a task list, with a fixed clock.
3. `butler/ask/route.ts`: access checks. Test a wrong token, the capture token, a disabled source, limits and size.
4. Model fallback. Test that no tools are passed, the AI limit is respected, and nothing in the database changes.
5. Run typecheck, lint and all tests, then show the diff.
6. YOU: approve, then deploy with `docs/BUTLER_DEPLOY.md`.
7. YOU: create the source and the shortcut, then ask "what is due today".

## Done when
- Siri reads a correct answer about today's tasks.
- The "Butler Note" token is refused by the ask route.
- A test shows that asking writes no task, note, memory, reminder or notification.

## Not in this task
Notes, memories or web questions, follow-up questions, changing anything by voice, Bangla.

## Open questions
- Are tasks enough, or should it also answer from notes? Notes widen what a stolen token can read.
