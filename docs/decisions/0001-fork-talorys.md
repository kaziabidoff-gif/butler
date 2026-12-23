# 0001: Fork Talorys as the cloud brain

Status: Accepted
Date: 2026-12-24

## Context
The Butler must run with the MacBook off, cost near zero and need little new code. Talorys is MIT licensed, runs on Cloudflare Agents with one SQLite Durable Object per user, and already has memory, tasks, approvals, Web Push and a Shortcuts event source.

## Decision
Fork Talorys, pin to one commit, and put our code under `butler/` folders.

## Consequences
Faster start and less to build. We depend on one small project. Keep upstream edits minimal so we can merge updates, and record each unavoidable edit in a decision note.
