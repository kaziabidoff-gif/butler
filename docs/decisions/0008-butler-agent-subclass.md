# 0008: Add Butler behaviour by subclassing the agent

Status: Accepted
Date: 2026-12-24

## Context
Spoken deadlines need code to run after an event creates a task, and before a reminder fires. Talorys has no plug-in point for either. Our code lives in `butler/` folders and upstream edits must stay minimal.

## Decision
`apps/agent/src/butler/agent.ts` extends the upstream agent and keeps the class name `TalorysAgent`. One upstream line changes: `apps/agent/src/index.ts` now exports the class from `./butler/agent` instead of `./agent/talorys-agent`.

## Consequences
The Durable Object binding, migration and stored data are unchanged. An upstream merge can conflict only on that line. We rely on two public methods, `runEventDispatcher` and `runAutomation`; if upstream renames them, typecheck fails on `override`. Deploys must be built from this repository (see `docs/BUTLER_DEPLOY.md`).
