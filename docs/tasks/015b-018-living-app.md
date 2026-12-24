# 015b to 018: the living app

Branch `feat/living-app`. One commit per task, in this order. Do not merge, deploy or push. No new packages. Nothing paid.

- 015b: the updater checks for the app's real name.
- 016: the approved designs (`grey-fog-star.html`, `living-app-design.html`): one living star, spring pages with swiping, burning tasks, signs, wide layout, flat star without WebGL2, still under Reduce Motion. Keep every feature; do not fake features the design shows and we lack.
- 017: voice may add a task with a reminder, and undo or correct the one it just added. Fixed rules decide what is saved. One short question when the day or time is missing, unclear or past. No duplicates, at most 10 a conversation. Recording limit 15 a minute; daily limit unchanged.
- 018: voice and Ask Butler answer general questions, task questions by code first. No private data unless needed. A switch and a daily limit (start 50) under Voice in Settings. Workers AI only.
- 019: on iPhone and iPad the microphone goes deaf after the first spoken answer (WebKit bug 218815). Close it before the voice and open a new one after; "Listening" only on real sound; never stuck; a log of the last 5 turns under Settings > Voice, with no audio or words. Other browsers keep one stream.
- 020: Butler talks naturally: the answer first, "Mr. Fool" only when code allows it, varied openings, times said as people say them, short answers. Same style in Ask Butler.

Order: 017, 019, 018, 020.

## 016: in the design, not in the app, so left out

- "Research this with Gemini" and "Ask before using Gemini".
- Memory's "Which is true?" choice card.
- Automations' "Last night" section.
- Settings: "Alarm before deadlines" and "Speak answers aloud".
- The full-screen permission page. Approvals keep their own card.

## 021: Remind me at the time I say

Applies to voice, typed tasks and Butler Note.

1. "Remind me to call Mom tomorrow at 5 pm": remind at exactly 5 pm.
2. "Remind me in 20 minutes": remind then, even within an hour.
3. "The demo is on Sunday, remind me on Saturday": due Sunday, reminder Saturday. Never swapped.
4. A deadline with no reminder time keeps the current rule. Due within an hour: 10 minutes before, or straight away.
5. A day but no time: 9 am. If passed today, ask for a time.

Always say back when. "Remind me at 4 instead" changes only the reminder. Existing tasks' reminders are left alone.
Order: after 020.
