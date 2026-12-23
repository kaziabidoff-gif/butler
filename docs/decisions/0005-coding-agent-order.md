# 0005: Control coding agents through commands first, screens last

Status: Accepted
Date: 2026-12-24

## Context
Screen control through Accessibility is fragile. Published benchmarks show low success on desktop tasks, and many macOS apps have incomplete accessibility trees. Headless commands, protocols and tmux are more reliable.

## Decision
Use this order: headless command or API (`claude -p`, `agy -p` through a pseudo-terminal wrapper, Cursor cloud API), then Agent Client Protocol, then tmux, then Accessibility only for GUI chat apps. Every run needs approval and its output is untrusted data.

## Consequences
Most runs are reliable and auditable. Typing into the ChatGPT and Claude desktop apps stays a fragile last resort and needs a per-app test.
