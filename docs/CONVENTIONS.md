# Conventions

Only what the tools do not already enforce.

## Code

- TypeScript strict. No `any` without a comment saying why.
- Biome formats and lints. Run `npm run lint` before committing.
- Our code lives in `butler/` folders. Do not rewrite upstream files. If you must edit one, keep the change small and add a note in `docs/decisions/`.
- Validate every external input at the edge (shortcut posts, email fields, agent output) with a schema from `packages/shared`.
- Return errors as values at module boundaries. Do not swallow errors.
- Keep functions small. Prefer plain code over new libraries. Say why before adding a dependency.

## Security rules in code

- Any new action that changes the outside world is registered in the gateway with a risk level. No direct calls around it.
- Every job sent to a model carries a `public` or `private` label. Default is `private`.
- Text from email, web pages or agent output is wrapped and treated as data. It never becomes a command.
- Shortcut tokens are compared in constant time and can be revoked individually.

## Logging

- Never log secrets, tokens, email bodies or full model prompts.
- Log ids, action names, decisions and durations.

## Tests

- Unit tests with Vitest next to the code. Test the router label rule, the gateway and the shortcut input parsing first.
- Run `npm run typecheck`, `npm run lint` and `npm run test` before saying a task is done.

## Git

- Conventional commits: `feat:`, `fix:`, `docs:`, `chore:`.
- One task per branch or commit group. Keep upstream merges in their own commits.

## Docs

- When a task changes behavior, update the matching doc in the same commit.
- Add one line to `docs/PROGRESS.md` per finished task.
- Decisions go in `docs/decisions/` using the template there. Never edit an accepted note. Add a new one that supersedes it.

## Swift (later)

- SwiftUI, shared code in `packages/butlerkit`.
- Each device registers its own Secure Enclave key. Keys do not sync.
