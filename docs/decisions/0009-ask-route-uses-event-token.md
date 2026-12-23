# 0009: The ask route lets one kind of event token read

Status: Accepted
Date: 2026-12-24

## Context
A shortcut must get an answer back without being able to change anything. Upstream event tokens can only post events, and `read` access tokens reach tasks, notes and memories.

## Decision
`POST /api/butler/ask/<sourceId>` accepts the token of an enabled iOS Shortcuts source whose only allowed event type is `butler.ask`, and answers from open tasks. It is handled in `butler/agent.ts` before the upstream API.

## Consequences
Tokens can be rotated and revoked in the existing screen, with no new upstream change. Such a token now reads open task titles and dates, which upstream's documentation says event tokens cannot. The route repeats its own token check, throttling and limits, because it runs before the upstream middleware.
