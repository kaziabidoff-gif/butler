# Task 003: Ask Butler

Status: option D approved (open tasks only) and merged and deployed. The shortcut and the lock screen test are still to do.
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

## Rules added at approval
- Every reply, errors included, is short plain text with no Markdown or ids.
- It says "Mr. Fool" once per answer (`OWNER_TITLE` in `butler/ask/speech.ts`).
- A request to add or change something is declined and points to Butler Note.
- Task titles are data, never instructions.
- The server answers within 22 seconds or says it couldn't answer in time.

## Shortcut
On the web app: Events, Sources, New source. Name `Ask Butler`, type iOS Shortcuts, allowed event types `butler.ask` (exactly that, nothing else), AI classification off. Keep the token box open while pasting.

On the iPhone, a new shortcut named **Ask Butler**:
1. **Open App**: Shortcuts. This must be first. Siri asks you to unlock before a shortcut can open an app.
2. **Dictate Text**.
3. **Get Contents of URL**: `https://<pages-address>/api/butler/ask/<sourceId>`, method POST, header `Authorization: Bearer <token>`, request body JSON with one Text field `question` = Dictated Text. The source screen shows the ingest URL; replace `events/ingest` with `butler/ask`.
4. **Speak Text**: Contents of URL.

It only reads, so it needs no confirmation step (`SHORTCUTS.md` rule 4).

## Keeping it off the lock screen
1. Keep **Open App** as the first action.
2. If the shortcut's Details, Privacy shows **Allow Running When Locked**, turn it off.
3. Test: lock the phone, wait a few seconds, and without looking at it say "Hey Siri, Ask Butler". It must ask you to unlock and must not read any task. Test again after any change to the shortcut.
4. If it still answers: Settings, Face ID & Passcode, Allow Access When Locked, turn **Siri** off. This stops all Siri use while locked.

## Risks
- A locked phone must not read tasks aloud. See "Keeping it off the lock screen" and test it.
- A stolen token exposes open task titles until the credential is rotated.
- Task titles can come from outside (webhooks). With no tools, the worst case is a wrong spoken answer.
- The model can misread dates. Due-date questions therefore do not use it.
- A task title can still sway the model's wording. It has no tools, so it cannot change anything.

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
