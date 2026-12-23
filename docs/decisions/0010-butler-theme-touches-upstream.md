# 0010: The Butler theme edits upstream web files

Status: Accepted
Date: 2026-12-24

## Context
A new look changes page markup, which a `butler/` folder alone cannot do.

## Decision
Colours, type, emblem, words and renaming live in `apps/web/src/butler/`. Upstream files are edited only where markup or wording must change; `docs/tasks/004-butler-theme.md` lists them. "Talorys" is renamed where translations are read, not message by message. The server switches the saved theme to dark once.

## Consequences
Taking an upstream release will conflict mainly in the page layouts. New upstream screens pick up the colours and name by themselves, but may use red or accent colours in ways to check. Restoring an old backup can bring back its saved theme.
