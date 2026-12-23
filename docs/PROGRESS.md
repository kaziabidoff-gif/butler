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

## Waiting for me
- 004: back up, merge `feat/butler-theme`, update (`docs/BUTLER_DEPLOY.md`). Then remove Butler from the Home Screen, add it again, sign in and turn notifications on.
- 004: on the iPhone, check that tapping the star raises the keyboard.
- 003: create the "Ask Butler" source and shortcut (`docs/tasks/003-ask-butler.md`).
- 003: locked-phone test. With the phone locked, "Hey Siri, Ask Butler" must read no task. If it does, switch the source off under Events, Sources.
- Browser tests (`npm run test:e2e`) were not run: they create a local secrets file, `apps/agent/.dev.vars`. Some expect the old words and layout, so expect failures. Say if they should be run and updated.
