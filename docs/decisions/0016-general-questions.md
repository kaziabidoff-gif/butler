# 0016: general questions

Date: 2026-12-24. Task 018.

## Decision

The star and Ask Butler answer any question, in this order:

1. Code answers what it can from the task list, with no model.
2. Fixed rules (`butler/ask/general.ts`) decide whether what is left is about the owner's tasks. If so, the model gets the open tasks, as before.
3. Anything else is a general question: the model gets the time, the question and earlier general turns. No tasks, notes or memory.

News, prices, weather and the like are refused by rule, without a model. Health, legal and money answers get a line about checking with a professional. The model has no tools, so no answer can change anything. It is always Workers AI, never Gemini or a paid model.

The owner can switch general questions off and set a daily limit (start 50, held by the owner's day). It counts inside the existing daily AI limit. Task questions and reminders are never stopped by it.

## Limits of the rules

Telling the two apart is done with words, so it can be wrong. A question that names a word from a task title, with "I", "my", "when" or a day in it, is treated as a task question and the tasks go with it (still to Workers AI only). A question about tasks worded in an unusual way may be answered as a general one.

When Cloudflare's free allowance is used up, the star cannot turn speech into text, so it says so. Ask Butler (Siri does the listening) and typed tasks and reminders keep working.
