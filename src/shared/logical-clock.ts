/**
 * Logical clock — the ONLY place in the codebase allowed to do date arithmetic.
 *
 * A "logical day" is a study-day that rolls over at 03:00 local time instead of
 * midnight. Late-night reviews (e.g. 02:50) therefore still count toward the
 * previous calendar day. All values crossing module boundaries are ISO date
 * strings (`YYYY-MM-DD`) representing an abstract calendar date with no timezone
 * or time-of-day attached.
 */

/** The hour (local wall-clock) at which one logical day rolls over into the next. */
export const DAY_CUTOFF_HOUR = 3;

const MS_PER_DAY = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Logical day for `instant`, observed from `timezone`, applying the 03:00 cutoff.
 *
 * Wall-clock time before 03:00 belongs to the previous calendar day — so 02:50
 * on Tuesday in São Paulo returns Monday. DST is handled implicitly: the instant
 * is resolved to the zone's wall-clock time, so skipped/repeated hours never
 * corrupt the result.
 *
 * @param instant  A point in time (validated `Date`).
 * @param timezone An IANA timezone identifier (e.g. `America/Sao_Paulo`).
 * @returns The logical day as an ISO date string (`YYYY-MM-DD`).
 */
export function toLogicalDay(instant: Date, timezone: string): string {
  if (!(instant instanceof Date) || Number.isNaN(instant.getTime())) {
    throw new TypeError("toLogicalDay: `instant` must be a valid Date");
  }

  const { year, month, day, hour } = wallClockParts(instant, timezone);
  const calendarUtc = Date.UTC(year, month - 1, day);
  const shift = hour < DAY_CUTOFF_HOUR ? -MS_PER_DAY : 0;
  return isoFromUtc(calendarUtc + shift);
}

/**
 * Inclusive list of logical days from `from` to `to`, in ascending order.
 *
 * Returns an empty array when `from` is after `to`.
 *
 * @param from First logical day, ISO date string (`YYYY-MM-DD`).
 * @param to   Last logical day, ISO date string (`YYYY-MM-DD`).
 */
export function enumerateDays(from: string, to: string): string[] {
  const fromUtc = utcFromIso(from);
  const toUtc = utcFromIso(to);
  if (fromUtc > toUtc) return [];

  const days: string[] = [];
  // Iteration happens in UTC, which has no DST discontinuities, so a fixed
  // 24h step lands cleanly on each successive calendar date.
  for (let ms = fromUtc; ms <= toUtc; ms += MS_PER_DAY) {
    days.push(isoFromUtc(ms));
  }
  return days;
}

/**
 * Whole logical days from `from` to `to` (`to - from`). Negative when `from` is
 * after `to`; zero for the same day. Used to derive `daysSinceReview`.
 *
 * @param from Earlier logical day, ISO date string (`YYYY-MM-DD`).
 * @param to   Later logical day, ISO date string (`YYYY-MM-DD`).
 */
export function differenceInDays(from: string, to: string): number {
  return Math.round((utcFromIso(to) - utcFromIso(from)) / MS_PER_DAY);
}

/**
 * The logical day `delta` days away from `logicalDay` (negative goes backward).
 *
 * @param logicalDay A logical day, ISO date string (`YYYY-MM-DD`).
 * @param delta      Whole number of days to shift.
 */
export function addDays(logicalDay: string, delta: number): string {
  return isoFromUtc(utcFromIso(logicalDay) + delta * MS_PER_DAY);
}

/**
 * Start of the ISO week (Monday) containing `logicalDay` — the granularity at
 * which review freezes are granted.
 *
 * @param logicalDay A logical day, ISO date string (`YYYY-MM-DD`).
 * @returns The Monday of that week, ISO date string (`YYYY-MM-DD`).
 */
export function weekStart(logicalDay: string): string {
  const utc = utcFromIso(logicalDay);
  const dayOfWeek = new Date(utc).getUTCDay(); // 0 = Sunday … 6 = Saturday
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  return isoFromUtc(utc - daysSinceMonday * MS_PER_DAY);
}

// ── internal helpers ────────────────────────────────────────────────────────

/** Wall-clock calendar parts of `instant` as seen in `timezone`. */
function wallClockParts(
  instant: Date,
  timezone: string,
): { year: number; month: number; day: number; hour: number } {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23", // 00–23; avoids the "24:00" midnight quirk of h24
    });
  } catch {
    throw new RangeError(`toLogicalDay: invalid timezone "${timezone}"`);
  }

  const parts = formatter.formatToParts(instant);
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((p) => p.type === type);
    if (!part) throw new Error(`logical-clock: missing "${type}" from formatter`);
    return Number(part.value);
  };

  return {
    year: lookup("year"),
    month: lookup("month"),
    day: lookup("day"),
    hour: lookup("hour"),
  };
}

/** Parse a strict `YYYY-MM-DD` string into a UTC-midnight epoch, rejecting invalid dates. */
function utcFromIso(iso: string): number {
  const match = ISO_DATE.exec(iso);
  if (!match) {
    throw new TypeError(`logical-clock: expected ISO date "YYYY-MM-DD", got "${iso}"`);
  }

  const [, y, m, d] = match;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const utc = Date.UTC(year, month - 1, day);

  // Reject overflow dates like 2026-02-30 by round-tripping the components.
  const back = new Date(utc);
  if (
    back.getUTCFullYear() !== year ||
    back.getUTCMonth() !== month - 1 ||
    back.getUTCDate() !== day
  ) {
    throw new RangeError(`logical-clock: "${iso}" is not a real calendar date`);
  }
  return utc;
}

/** Format a UTC-midnight epoch as `YYYY-MM-DD`. */
function isoFromUtc(ms: number): string {
  const date = new Date(ms);
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidTimezone(timezone: string): boolean {
  if (timezone.trim().length === 0) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}
