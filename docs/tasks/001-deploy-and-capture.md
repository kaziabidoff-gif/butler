# Task 001: Deploy the fork and send a first note from a Shortcut

Phases 0 and 1. Read first: `docs/PROJECT_OVERVIEW.md`, `docs/BUTLER_ARCHITECTURE.md` (flow 1), `docs/SHORTCUTS.md`.

## Goal
A spoken or typed note from an iPhone Shortcut shows up as a task in the web app, and a test push reaches the phone.

## Steps
1. YOU: fork the Talorys repository and clone it. Pin to the current commit.
2. Run `npm install`, then `npm run typecheck` and `npm run test`. Fix nothing upstream. Report failures.
3. Read `docs/event-ingestion.md` in the repo. Write down the exact fields of the `ios_shortcuts` source and update the Payload section of `docs/SHORTCUTS.md`.
4. YOU: deploy with the installer built from the fork: `npm run build -w create-talorys`, then `node packages/create-talorys/dist/cli.js --dir ../butler-deploy`. Sign in to Cloudflare through the browser (no API token). Type the owner password into the installer's hidden prompt, never into a file.
5. YOU: open the deployed address on the iPhone, add it to the Home Screen, open it from there, and turn on notifications with a tap.
6. Send a test push from the app. Confirm it arrives.
7. Create a token for the `ios_shortcuts` source named for the Add to Butler shortcut.
8. YOU: in the web app, open Events > Rules and create a rule that matches the event type `capture.note` and runs a "Create task" action with the title `{{title}}`.
9. YOU: build the Add to Butler shortcut: Dictate Text, then Get Contents of URL with POST and a flat JSON body, then Show Notification with the result. Name it so Siri can run it.
10. Run it by Siri. Confirm the note appears as a task.
11. Repeat the post from the Mac Shortcuts app with flat JSON. Record whether it works.

## Files touched
`docs/SHORTCUTS.md` (payload section), `docs/PROGRESS.md`. No upstream code changes expected.

## Done when
- A test push reached the iPhone.
- A Siri-dictated note became a task.
- The Mac post result is recorded in `docs/PROGRESS.md` open questions.

## Do not
- Do not read or print secrets or tokens.
- Do not add any Butler code yet.
