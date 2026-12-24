# 0014 Voice may add a reminder

Date: 2026-12-24. Status: accepted (asked for by the owner in task 017). Narrows "voice changes nothing" from 0012.

## Decision

- The star may add a task with a reminder, and undo or correct the one it just added in that conversation. Nothing else. Ask Butler stays read-only.
- It saves at once, without the approval step, because the words are the owner's own and Undo is one tap or word away. The owner asked for this.
- Fixed rules read the transcribed words (`voice/command.ts`). No model takes part, and task or answer text never reaches these rules.
- Undo deletes the task and the reminder that came with it, which were created moments before by the same voice.
- A missing, unclear or past day or time gets one question. A bare hour such as "at 10" is unclear.
- The reminder time is the spoken-deadline one from task 002: 18:00 the day before, else 09:00 on the day, else an hour before.
- At most 10 new tasks a conversation. The recording limit is 15 a minute; the daily AI limit is unchanged.

## Upstream files edited

- `apps/web/src/pages/TasksPage.tsx`: the "Add a task by voice" button.
