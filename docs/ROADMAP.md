# Roadmap

Phases in order. Each phase is done only when its check passes. Day one aims for phases 0 to 3. The rest follow as time allows.

## Phase 0: Deploy the fork
Fork Talorys, deploy to Cloudflare free, set the password, install the web app on the iPhone, turn on push.
Done when: a test push reaches the iPhone.

## Phase 1: Capture from Shortcuts
Add to Butler shortcut (Siri phrase, Action button) posts to the `ios_shortcuts` event source with its own token.
Done when: a spoken note appears as a task in the web app.

## Phase 2: Tasks, brief and approvals
Task list, a daily Cron brief sent as push, Allow and Deny approvals from the phone, audit log.
Done when: the brief arrives on schedule and an approval round trip works from a notification.

## Phase 3: Model router
Workers AI default, label rule for public and private, Gemini free for heavy public jobs, the per-task Allow for private ones, a setting to switch to Claude Haiku.
Done when: a private job is blocked from Gemini until Allow, and tests cover that rule.

## Phase 4: Mail to tasks
Forwarding or Shortcuts email trigger, isolated reader, fields only, user approves each task.
Done when: a real course email becomes an approved task. Blocked until the university question is answered.

## Phase 5: Coding-agent control
Run `claude -p` through GitHub Actions, then local `claude -p` and `agy -p` from the Mac helper, with approval and untrusted output.
Done when: one run starts from the phone and its result comes back.

## Phase 6: Offline
Reminders mirror, local cache of open tasks and 14 days of deadlines, morning read-out shortcut, service worker cache.
Done when: with the network off, today's reminders are read aloud on both devices.

## Phase 7: Voice quality and screen control
Whisper test on the user's own 20 commands, Accessibility test of the chat apps, then optional screen control.
Done when: the speech service is chosen from measured results.

## Phase 8: Swift app
One small native app for both devices, only if the web app and Shortcuts are not enough.
