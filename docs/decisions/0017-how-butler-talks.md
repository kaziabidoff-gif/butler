# 0017: how Butler talks

Date: 2026-12-24. Task 020.

## Decision

Rules in `apps/agent/src/butler/ask/style.ts`, not the model, decide the manner:

- The answer comes first. No title at the start of an answer.
- "Mr. Fool" is used in the greeting, the goodbye, when something is overdue or urgent, and otherwise in at most one answer in five, at the end of a sentence. The model is told on each turn whether it may use it; an unwanted one is removed.
- A greeting opens the first answer, and again only after ten minutes without one.
- "Done.", "Of course.", "Certainly." and "As you wish." open confirmations in turn.
- The screen keeps exact dates and times. Each spoken line carries a second form ("tomorrow at 10") when it differs.
- Lists read three items, then ask "Want the rest?". Errors and questions about missing details stay plain.

Kept between conversations: when Butler last answered, how long since the title, and the last opening used. No words.

## Where Ask Butler differs

A shortcut cannot be answered back, so a long list ends "and 4 more." instead of asking. Its reply is the spoken form, as Siri reads it.

## Limits

Times are recognised in the shapes code writes and the usual "2026-12-25 20:00". A model that writes a time another way is read as written. A model may also not follow the tone it is asked for.
