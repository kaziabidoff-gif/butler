import { getZonedParts, zonedTimeToUtc } from "@talorys/shared";

const HOUR_MS = 3_600_000;

/**
 * 18:00 the day before; else 09:00 on the due day; else one hour before.
 * A choice counts only if it is still ahead and earlier than the due time.
 * Due within the hour: 10 minutes before, or straight away if that has passed.
 */
export function reminderTime(due: Date, now: Date, timeZone: string): Date | null {
  if (due <= now) return null;
  if (due.getTime() - now.getTime() <= HOUR_MS) {
    const tenBefore = new Date(due.getTime() - HOUR_MS / 6);
    // Reminders are kept to the minute, so "straight away" is the next one.
    return tenBefore > now ? tenBefore : new Date((Math.floor(now.getTime() / 60_000) + 1) * 60_000);
  }
  const d = getZonedParts(due, timeZone);
  const eve = new Date(Date.UTC(d.year, d.month - 1, d.day - 1));
  const choices = [
    zonedTimeToUtc(eve.getUTCFullYear(), eve.getUTCMonth() + 1, eve.getUTCDate(), 18, 0, timeZone),
    zonedTimeToUtc(d.year, d.month, d.day, 9, 0, timeZone),
    new Date(due.getTime() - HOUR_MS),
  ];
  return choices.find((c) => c > now && c < due) ?? null;
}

export function describeWhen(date: Date, timeZone: string, withYear = false): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const year = withYear ? ` ${parts.year}` : "";
  return `${parts.weekday} ${parts.day} ${parts.month}${year}, ${parts.hour}:${parts.minute}`;
}

/** The push text: what was heard, then what was set. */
export function confirmationText(
  title: string,
  due: Date,
  reminder: Date | null,
  now: Date,
  timeZone: string,
  noReminderBecause = "the reminder times have already passed",
): string {
  const heard = title.trim().replace(/[.!?\s]+$/, "");
  // Show the year when the date is far enough off that it could be a surprise.
  const withYear = Math.abs(due.getTime() - now.getTime()) > 300 * 24 * HOUR_MS;
  const set = reminder
    ? `Reminder ${describeWhen(reminder, timeZone)}.`
    : `No reminder: ${noReminderBecause}.`;
  return `${heard.charAt(0).toUpperCase()}${heard.slice(1)}. Due ${describeWhen(due, timeZone, withYear)}. ${set}`;
}
