// Helpers for interpreting venue.opening_hours JSONB. Stored shape:
//   { mon: { open: "18:00", close: "02:00" }, ..., sun: { open: "18:00", close: "02:00" } }
//   { mon: null } means "closed Mondays".
// Close times that are smaller than open times are treated as next-day
// (e.g. open 22:00, close 02:00 → open from 22:00 through 02:00 next day).

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

type Day = (typeof DAY_KEYS)[number];

type OpeningHours = Partial<
  Record<Day, { open: string; close: string } | null>
>;

function inTimezone(now: Date, tz: string): { day: Day; minutes: number } {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const map: Record<string, string> = {};
  for (const p of parts) if (p.type !== 'literal') map[p.type] = p.value;

  const wd = (map.weekday ?? '').toLowerCase().slice(0, 3) as Day;
  const hours = Number(map.hour ?? '0');
  const h = hours === 24 ? 0 : hours;
  const m = Number(map.minute ?? '0');
  return { day: wd, minutes: h * 60 + m };
}

function parseTime(s: string): number {
  const [h, m] = s.split(':').map((n) => Number(n));
  return (h || 0) * 60 + (m || 0);
}

/**
 * True when the venue is currently within its declared opening_hours.
 *
 * Two cases per day:
 *   - normal span (open < close): now is in [open, close) of today.
 *   - overnight span (close <= open): split into two windows —
 *       today: [open, 24:00)
 *       tomorrow (= today from caller's POV): [00:00, close)
 *     We model this by checking BOTH today's window (for the evening side)
 *     and yesterday's window (for the post-midnight tail).
 *
 * If opening_hours is null or has no day keys, returns `true` so missing
 * data doesn't silently suppress alerts.
 */
export function isWithinOpeningHours(
  openingHours: unknown,
  timezone: string,
  now: Date = new Date(),
): boolean {
  if (!openingHours || typeof openingHours !== 'object') return true;
  const hours = openingHours as OpeningHours;
  if (Object.keys(hours).length === 0) return true;

  const { day, minutes } = inTimezone(now, timezone || 'Europe/Lisbon');

  // Today's window — match for both normal and the evening side of overnight.
  const today = hours[day];
  if (today) {
    const o = parseTime(today.open);
    const c = parseTime(today.close);
    if (c > o) {
      if (minutes >= o && minutes < c) return true;
    } else if (c < o) {
      // Overnight: evening side runs from open until midnight today.
      if (minutes >= o) return true;
    }
  }

  // Post-midnight tail belongs to YESTERDAY's overnight span.
  const yesterdayIdx = (DAY_KEYS.indexOf(day) + 6) % 7;
  const yesterday = hours[DAY_KEYS[yesterdayIdx]];
  if (yesterday) {
    const o = parseTime(yesterday.open);
    const c = parseTime(yesterday.close);
    if (c < o && minutes < c) return true;
  }

  return false;
}
