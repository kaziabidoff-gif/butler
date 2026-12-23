# Task 002: Spoken deadlines become due dates and reminders

Status: option D approved and built on `feat/spoken-deadlines`. Not deployed.
Phase 2 work. Read first: `docs/SHORTCUTS.md` (payload), `docs/BUTLER_ARCHITECTURE.md`.

## Goal
"report due Friday", said to the shortcut, gives a task with a real due date and a reminder that pushes to the phone.

## What the code does today (commit 957e72d)
- A rule's Create task action takes only a due preset: none, today, tomorrow, in 3 days, in 7 days (17:00). It cannot take a date from the text (`apps/agent/src/events/rules.ts`, `resolveDuePreset`).
- Tasks have `due_at`. A due date alone sends nothing.
- Reminders are a separate thing: a one-time automation at a local time, which creates a notification and a push (`agent/scheduling.ts`, `agent/talorys-agent.ts`). Nothing links a reminder to a task, so completing the task does not stop it.
- The chat agent can create both, but access tokens cannot call chat (`remote/allowlist.ts`).
- A date without a time already means 23:59 local (`services/time.ts`). The deployment's time zone is Asia/Dhaka.

## Options

| | How | For | Against |
| --- | --- | --- | --- |
| A | Rules and presets only | No code | Cannot read "Friday". Does not meet the goal |
| B | Shortcut finds the date (Get Dates from Input) and adds an Apple Reminder | No code, alert works offline | The Butler's task still has no date. Each device's shortcut holds the logic |
| C | Shortcut calls `/api/tasks` and `/api/automations` with an access token | No agent code | Token can read and change tasks, notes and memories, which breaks "minimal access". Date logic on the phone |
| D | Agent reads the date with fixed rules in `butler/` | Free, same answer every time, testable, text stays in our Worker | Understands only the phrases we write. English only |
| E | Agent asks Workers AI for the date | Handles free phrasing | Can get date arithmetic wrong, answers vary, uses the daily allowance shared with chat and speech |

**Recommended: D.** A wrong deadline is worse than a missing one. If a phrase is not recognised, the task stays undated. E can be added later for those misses, asking the model only to find the phrase while code computes the date.

Inside D: a small parser of our own, or the `chrono-node` library. Recommended: our own, because the phrase list is short, we control false matches, and it adds no dependency. Switch to `chrono-node` if real notes outgrow it.

## Rules as approved
- Phrases: today, tonight, tomorrow, a weekday, "next Friday", "in 3 days", "in 2 weeks", "5 January", "January 5th", number-only dates (day first), each with an optional time such as "at 5 pm".
- A date counts only after "due", "by", "before" or "on", or when it ends the note.
- "Friday" is the next Friday, including today. "next Friday" is the one after that. A date without a year means the next one.
- No time given: due 23:59, in the time zone set in the app (Asia/Dhaka).
- Reminder at 18:00 the day before; if passed, 09:00 on the due day; if passed, 1 hour before. If all have passed, the date is set without a reminder and the push says so.
- The title stays as spoken. The push shows the full result.
- The same event never gets a second reminder.
- The reminder of a finished task is switched off, not deleted.

## Known limits (the note stays undated, or the push shows what was set)
- Numbers in words ("in three days"), short month names ("5 Jan"), "next week" and Bangla are not read.
- "at 5" without am or pm is not read as a time.
- "on Sunday's class" is not read as a date.
- If the app restarts between setting the date and creating the reminder, that note gets no reminder. This favours never creating two.
- "Run now" on a reminder ignores whether its task is finished.

## How it hooks in
`apps/agent/src/butler/agent.ts` defines `ButlerAgent extends TalorysAgent`. It overrides `runEventDispatcher`: run the upstream method, then date the tasks that `capture.note` events just created. One upstream line changes, in `apps/agent/src/index.ts`, to export `ButlerAgent as TalorysAgent`. The exported name stays, so the Durable Object and its data stay.

Dates are worked out from the time the event arrived. Only events from the last 24 hours whose task is open and undated are handled. A `butler_event_dates` table, created by our code, records each event once. A missed run is picked up on the next one, with no polling.

Creating a reminder from the user's own words is an internal write, like the rule that creates the task. It sends nothing to anyone else, so it needs no approval.

## Steps
Each code step starts with a failing test.
1. Write `docs/decisions/0008-butler-agent-subclass.md`.
2. `butler/dates/parse.ts`: text, arrival time and time zone in, due time or nothing out. Test the phrases, false matches ("call May about the report"), past times and month ends.
3. `butler/dates/reminder.ts`: the reminder time rule, with tests.
4. `butler/dates/apply.ts`: set `due_at`, create the reminder, record it, push the confirmation. Test that a repeat run does nothing and that a task with a date is left alone.
5. `butler/agent.ts` and the export line. Test from a posted event to task, date and reminder.
6. Switch off the reminder of a finished task when it comes due (override `runAutomation`), with a test.
7. Run typecheck, lint and test.
8. YOU: approve, then deploy by following `docs/BUTLER_DEPLOY.md`.
9. YOU: say "report due Friday". Check the date on the task and the confirmation push.

## Done when
- "report due Friday" gives a task dated that Friday and a reminder that pushed to the iPhone.
- A note with no date phrase gives an undated task, as before.

## Not in this task
Bangla, repeating deadlines, editing the title, Apple Reminders mirror (phase 6), showing the reminder on the task screen.
