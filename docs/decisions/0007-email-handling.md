# 0007: Light email protection, tasks by approval

Status: Accepted
Date: 2026-12-24

## Context
The user wants course emails turned into tasks without leaking personal mail, and asked not to over-engineer protection. University mail is probably Google Workspace. Whether forwarding or app access is allowed is unchecked.

## Decision
Forward only course mail. An isolated reader with no tools extracts fields only. Email-derived text never goes to a free model unless the user allows that one task. Bodies are encrypted when stored. The model still reads plain text, so this is not end-to-end. Every task is approved by the user.

## Consequences
Low effort and real protection against the main leaks. If the university blocks forwarding, a Shortcuts email trigger that posts only sender and subject is the fallback.
