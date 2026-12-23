# Shortcuts

Shortcuts capture events and read things aloud. They never approve anything. The Butler does the thinking.

## Rules

1. Keep each shortcut tiny: one flat JSON post to one URL.
2. Each shortcut has its own revocable token with minimal access. Never share a shortcut by iCloud link, because the token travels with it.
3. Automations do not sync between devices. Set them up on each one and list them below.
4. Run unattended only for read-only shortcuts. Anything that posts data asks for confirmation until trusted.
5. Email and message triggers send sender and subject only, never the body.
6. Nested JSON crashed Shortcuts on a Mac in a user report. Keep payloads flat and test the Mac first.

## The set

| Shortcut | Trigger | Does | Offline |
| --- | --- | --- | --- |
| Add to Butler | Siri phrase, Action button, Mac menu bar or hotkey | Dictate Text, post to the event source | No, queue and retry |
| Send to Butler | Share sheet on mail, page, PDF | Post the item for a task | No |
| Course mail catcher | Email trigger, filtered by sender or subject | Post sender and subject only | No |
| Morning brief | Time of day, or Study Focus on | Get today's reminders, speak them | Yes |
| Arrive at campus | Arrive trigger | Read the day's deadlines | Yes |
| Deadline snooze | Notification action or widget | Mark done or snooze through the Butler | No |
| Mac folder watcher | Folder trigger on a Downloads subfolder | Post a new assignment PDF as a task candidate | No |
| Tidy a note | Any | On-device Use Model cleans text before posting | Yes |

## Payload

Checked against the code at commit `957e72d` (`eventIngestPayloadSchema` in `packages/shared/src/events.ts`).

`POST https://<pages-address>/api/events/ingest/<sourceId>` with headers `Authorization: Bearer <token>` (token starts with `tev_`) and `Content-Type: application/json`. Body up to 32 KiB.

| Field | Required | Rules |
| --- | --- | --- |
| `type` | yes | 1 to 120 characters: letters, digits, `. _ : / -`, starting with a letter or digit |
| `external_id` | yes | 1 to 200 characters, unique per note. May be sent as the `Idempotency-Key` header instead |
| `title` | yes | 1 to 200 characters after trimming |
| `description` | no | up to 2,000 characters |
| `occurred_at` | no | ISO 8601 with a UTC offset |
| `payload` | no | JSON object. Leave it out to keep the body flat |

Unknown fields are rejected with 400. A repeated `external_id` returns 200 with `duplicate: true` and does nothing. A new event returns 202.

Add to Butler sends `type` = `capture.note`, `external_id`, `title`:

```json
{"type": "capture.note", "external_id": "2026-12-24T14:05:09+06:00", "title": "Buy printer paper"}
```

An accepted event does not become a task by itself. A rule under Events, Rules must match `capture.note` and run Create task with title `{{title}}`.

## Ask Butler

Reads open tasks aloud and changes nothing. Setup and the lock screen test are in `docs/tasks/003-ask-butler.md`. It uses its own source, allowed event type `butler.ask`.

## Limits

- Apple Intelligence needs an iPhone 15 Pro or newer. Its language list does not include Bangla. Test with your own text.
- The Mac email trigger works only for accounts added to the Mail app. Unverified for the university account.
- `shortcuts run` on the Mac can start a shortcut from the command line, so the Mac helper can use one.

## Setup log

Record each device, shortcut and date here.

| Date | Device | Shortcut | Result |
| --- | --- | --- | --- |
| 2026-12-24 | iPhone (iOS 27) | Butler Note (listed above as Add to Butler) | Runs from Siri, returns `accepted: true`, task appears in Tasks |
| 2026-12-24 | Mac | Butler Note, synced from the iPhone through iCloud | Returns `accepted: true` |

## Troubleshooting

- **400 while setting up:** fixed by redoing the request settings in Get Contents of URL.
- **UNAUTHORIZED:** fixed by rotating the credential on the event source, then pasting a fresh URL and token. Tokens start with `tev_`.
- **Building from a description:** iOS 27 can build and edit the shortcut from a description. Never put the real token in the description.
