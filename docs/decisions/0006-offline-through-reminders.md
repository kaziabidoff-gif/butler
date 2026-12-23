# 0006: Offline reminders through Apple Reminders

Status: Accepted
Date: 2026-12-24

## Context
Light tasks must work without a network and without loading the devices. iOS keeps only 64 pending local notifications per app. Reading reminders needs full EventKit access.

## Decision
Mirror approved tasks into Apple Reminders so the system fires alerts offline on both devices and iCloud syncs them. Use local notifications for the nearest 64 as a second layer. Keep a small local copy of open tasks and the next 14 days of deadlines on the Mac. No model runs on the device.

## Consequences
Alerts survive offline with no custom alarm code. The mirror is made only when the Mac has been awake. AI requests queue until the network returns.
