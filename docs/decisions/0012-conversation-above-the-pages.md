# 0012 The conversation lives above the pages

Date: 2026-12-24. Status: accepted (asked for by the owner in tasks 013 and 013b).

## Decision

- One conversation is held in `AppShell`, with one microphone stream and one star element that is moved between places.
- Its last six turns are kept in the Durable Object's memory only, so follow-ups work and nothing is written down. A restart forgets them.
- The voice route answers with lines of JSON, so the first sentence can be spoken early.

## Upstream files edited

- `apps/web/src/components/AppShell.tsx`: holds the conversation, shows the strip, ends it on sign-out.
- `apps/web/src/pages/TodayPage.tsx`: the large place for the star.
- `apps/web/src/pages/ChatPage.tsx`: a star button beside the text box.
