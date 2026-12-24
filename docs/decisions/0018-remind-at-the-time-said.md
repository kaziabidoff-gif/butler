# 0018 Remind me at the time said

Date: 2026-12-24. Status: accepted (asked for by the owner in task 021). Replaces the reminder-time line in 0014.

## Decision

- "Remind me" sets the reminder at the time said, for voice, the task box and Butler Note. All three use `voice/command.ts` to read the words and `dates/remind.ts` to settle the moment. No model takes part.
- With no separate deadline, the task is due when the reminder comes.
- With two days in one sentence, the reminder's is the one said straight after "remind me", or else the one not called a deadline. If neither settles it, Butler asks.
- A day with no time means 9 am. If that has passed, Butler asks. A bare hour such as "at 10" is still asked about.
- "Midnight" means the end of the day named, or of today.
- "Add a task", and "remind me ... by Friday", name a deadline and keep the deadline rule.
- The deadline rule now reminds 10 minutes before something due within the hour, or at once.
- "Remind me at 4 instead" moves only the reminder just set by voice. Older tasks are never touched.

## Limits

- The task box reads only text that says "remind me". Other typed tasks get no reminder, as before.
- Chat is unchanged: the model sets those reminders with its own tool.
- A note cannot be asked a follow-up, so its question arrives as a notification.

## Upstream files edited

- `apps/web/src/pages/TasksPage.tsx`: "remind me" goes to `/api/butler/typed`, and the reply is shown.
