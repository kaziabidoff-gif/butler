# 0002: Start on free models, paid by choice

Status: Accepted
Date: 2026-12-24

## Context
The goal is near zero monthly cost. Workers AI has a free daily allowance. Gemini has a free tier. The Claude API is pay-as-you-go prepaid credit, separate from any chat subscription, and light Haiku use costs well under a dollar a month.

## Decision
Workers AI handles everyday and private work. Gemini free handles heavy public work. Claude Haiku, with a stronger model for hard jobs, is a setting the user switches on when the free model is not good enough.

## Consequences
Costs stay near zero at first. Free limits can change, and quality varies by job. Switching models must stay a configuration change, not a code change.
