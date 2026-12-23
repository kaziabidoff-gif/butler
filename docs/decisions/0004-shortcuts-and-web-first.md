# 0004: Siri, Shortcuts and the web app come first

Status: Accepted
Date: 2026-12-24

## Context
FlowAI is optional, not the centre. A native iPhone app needs the paid Apple program for push and iCloud, and free-signed apps expire after 7 days. Talorys already installs to the Home Screen with Web Push and accepts Shortcuts posts.

## Decision
Version one uses Siri and Shortcuts for capture and read-outs, and the installed web app for chat, tasks and approvals. One small native Swift app comes later, and FlowAI code may feed it.

## Consequences
No new app code and no Apple fee at the start. The web app needs the network, so offline comes from Reminders and Shortcuts. Automations are per device and must be set up on each one.
