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
