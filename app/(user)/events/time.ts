/**
 * Event times are UTC instants. They are shown, and HR enters them, in the company zone the
 * service publishes, not the browser's, so everybody sees the same wall-clock time.
 */

const parts = (instant: Date, zone: string) => {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(instant).map((p) => [p.type, p.value]),
  );
  return values as Record<"year" | "month" | "day" | "hour" | "minute" | "second", string>;
};

/** Milliseconds the zone is ahead of UTC at that instant. */
function offset(instant: Date, zone: string) {
  const p = parts(instant, zone);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(instant.getTime() / 1000) * 1000;
}

/** "2027-01-10T10:00" in the zone → ISO UTC instant. Re-checks the offset once for DST edges. */
export function zonedInputToInstant(local: string, zone: string): string {
  const [date, time] = local.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let guess = wall - offset(new Date(wall), zone);
  guess = wall - offset(new Date(guess), zone);
  return new Date(guess).toISOString();
}

/** ISO instant → "2027-01-10T10:00" in the zone, for datetime-local inputs. */
export function instantToZonedInput(instant: string, zone: string): string {
  const p = parts(new Date(instant), zone);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Start of a calendar date (YYYY-MM-DD) in the zone, as an ISO instant. */
export const zonedDayStart = (date: string, zone: string) => zonedInputToInstant(`${date}T00:00`, zone);

export function nextDay(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export function zoneLabel(zone: string, at = new Date()) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" })
    .formatToParts(at).find((p) => p.type === "timeZoneName")?.value;
  return name ? `${zone} (${name})` : zone;
}

/** "Thu 31 Dec 2026, 18:00 – 21:00" or across days, in the zone. */
export function scheduleLabel(startsAt: string, endsAt: string, zone: string) {
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const start = new Date(startsAt), end = new Date(endsAt);
  const sameDay = day.format(start) === day.format(end);
  return `${day.format(start)}, ${time.format(start)} – ${sameDay ? "" : `${day.format(end)}, `}${time.format(end)}`;
}

export function zonedToday(zone: string) {
  const p = parts(new Date(), zone);
  return `${p.year}-${p.month}-${p.day}`;
}

/** "31 Dec 2026, 18:00" in the zone. */
export const dateTimeLabel = (instant: string, zone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: zone, dateStyle: "medium", timeStyle: "short", hourCycle: "h23" }).format(new Date(instant));
