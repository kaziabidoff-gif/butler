# 0003: Private data goes to Gemini free only with a per-task Allow

Status: Accepted
Date: 2026-12-24

## Context
Content sent to the Gemini free tier may be used to improve Google's products. Some heavy tasks involve private data such as course emails. The user wants to be able to choose to send such a task.

## Decision
The router blocks private jobs from free tiers by default. When a heavy task is private, the Butler stops and shows exactly what it would send, with the free-tier warning, and asks Allow or Deny through a push. One Allow covers that one task. There is no always-allow.

## Consequences
The user keeps control and one tap cannot open the whole mailbox. Heavy private tasks take one extra step.
