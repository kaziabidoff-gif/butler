# Progress

Update this file at the end of every task: tick the box and add one line under Log.

## Phases
- [x] 0 Deploy the fork
- [x] 1 Capture from Shortcuts
- [ ] 2 Tasks, brief and approvals
- [ ] 3 Model router
- [ ] 4 Mail to tasks
- [ ] 5 Coding-agent control
- [ ] 6 Offline
- [ ] 7 Voice quality and screen control
- [ ] 8 Swift app

## Tasks
- [x] 001 Deploy the fork and send a first note from a Shortcut
- [x] 002 Spoken deadlines become due dates and reminders
- [ ] 003 Ask Butler
- [ ] 004 Butler theme
- [ ] 005 Rename to Grey Fog
- [ ] 006 Evening heads-up
- [ ] 007 Talk to the star
- [ ] 008 A living emblem
- [ ] 013 Hands-free conversation, and the star that follows
- [ ] 014 Evening push includes tonight

## Open questions
- Does the BRAC Google account allow forwarding or app access? Is there a domain for Cloudflare Email Routing?
- How does Whisper do on the user's own voice (Workers AI vs Groq)?
- Do the ChatGPT and Claude desktop apps expose chat text to Accessibility?
- Which iPhone model? It decides whether Apple's on-device model is available.
- Does a flat JSON post work from Shortcuts on the Mac? Yes (2026-12-24).

## Log
Format: `YYYY-MM-DD task id: what changed`
2026-12-24 001: fork pinned at 957e72d; install, typecheck and tests pass (Node 25.9.0); payload fields written to SHORTCUTS.md
2026-12-24 001: fork deployed with the fork's installer; install folder is ../butler-deploy
2026-12-24 001: iPhone shortcut "Butler Note" runs from Siri, returns accepted: true and the task appears; Mac post (step 11) still open
2026-12-24 001: step 11 done, the same shortcut synced to the Mac through iCloud and returned accepted: true; task 001 closed
2026-12-24 002: built and tested on feat/spoken-deadlines; not deployed
2026-12-24 002: deployed, status check healthy; closed on the user's instruction, spoken test on the iPhone not yet reported
2026-12-24 003: plan written, not approved
2026-12-24 003: option D built and tested on feat/ask-butler; not merged or deployed
2026-12-24 003: merged and deployed, status check healthy; shortcut and lock screen test not yet done
2026-12-24 004: theme built on feat/butler-theme; not merged or deployed
2026-12-24 005 to 008: built and tested on feat/grey-fog; not merged or deployed
2026-12-24 013, 013b and 014: built and tested on feat/conversation; not merged or deployed
2026-12-24 015b: the updater now checks for the app's own name, so an update no longer reports a false failure (feat/living-app)
2026-12-24 016: the living app built and tested on feat/living-app; not merged or deployed
2026-12-24 017: reminders by voice built and tested on feat/living-app; not merged or deployed

## Waiting for me
- 013: on the iPhone, from the Home Screen app: hold a short conversation and check later answers play without a tap and loud enough (silent switch on and off, and with headphones); note the "Voice began ... after you stopped" line for a few questions; check it never answers itself on speaker; try a noisy place and Done.
- 013b: change pages while it listens, thinks and speaks; drag the small star across; lock the phone and check the orange dot goes; open the keyboard in Chat.
- 004 to 008: back up, merge `feat/grey-fog`, update (`docs/BUTLER_DEPLOY.md`). Then remove the app from the Home Screen, add it again (that picks up the name Grey Fog), sign in and turn notifications on.
- 006: the evening push shows task names on the lock screen. If nobody should see them: iPhone Settings, Notifications, Grey Fog, Show Previews, When Unlocked.
- 006: after 21:00 on an evening with a task due tomorrow, check the push arrives once.
- 007: on the iPhone, from the Home Screen app: tap the star and allow the microphone; ask "What is due this week?"; check you hear the answer (try with the silent switch on and off); check the orange microphone dot goes away after Done, after Cancel and after leaving the app; try it in flight mode; try "Type instead".
- 008: on the iPhone, check the heartbeat on Today is easy to see, typing in Chat feels as fast as before, and nothing moves with Reduce Motion on.
- 003: create the "Ask Butler" source and shortcut (`docs/tasks/003-ask-butler.md`).
- 003: locked-phone test. With the phone locked, "Hey Siri, Ask Butler" must read no task. If it does, switch the source off under Events, Sources.
- Browser tests (`npm run test:e2e`) were not run: they create a local secrets file, `apps/agent/.dev.vars`. Some expect the old words and layout, so expect failures. Say if they should be run and updated.
- 2026-12-24 019: on iPhone and iPad the microphone is reopened after every spoken answer and never left deaf; Settings > Voice shows the last 5 turns. Needs checking on a real iPhone.
- 2026-12-24 018: the star and Ask Butler answer general questions with Workers AI, with nothing private sent along; a switch and a daily limit (50) under Settings > Voice.
- 2026-12-24 020: Butler talks naturally: the answer first, the title rarely, one greeting, times said as people say them, short lists with "Want the rest?".
- 2026-12-24 021: "remind me" comes at the time said (voice, task box, Butler Note), a day alone means 9 am, and Butler says back when; deadlines due within the hour remind 10 minutes before.
