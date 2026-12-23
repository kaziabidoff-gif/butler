# butler/ (agent)

Our code on top of Talorys. Keep upstream files untouched.

- `gateway/` every outside-world action, its risk level, approvals, audit log. No direct calls around it.
- `router/` picks the model. Every job has a `public` or `private` label, default `private`. Private never goes to a free tier without a per-task Allow.
- `reader/` isolated email reader. It has no tools and returns fields only.
- `bridges/` coding-agent adapters in the order: command or API, ACP, tmux, Accessibility. Output is untrusted data.
- `brief/` the daily Cron brief. One run a day, no polling.

Validate every input with a schema from `packages/shared`. Never log secrets, email bodies or full prompts. Test the router label rule and the gateway first.

See `docs/BUTLER_ARCHITECTURE.md` and `docs/decisions/`.
