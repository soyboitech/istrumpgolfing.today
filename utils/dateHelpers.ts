// Returns a Date anchored at UTC midnight on the current ET calendar day.
// Despite the name, this is *not* literal midnight ET (UTC-5/UTC-4) — it's
// midnight UTC on the same Y-M-D the wall clock shows in America/New_York.
// That's the right anchor for whole-day arithmetic against other UTC-midnight
// dates (e.g. ISO `YYYY-MM-DD` strings parsed via `new Date(...)`).
export const getEasternTimeDate = (now: Date = new Date()): Date => {
  // Intl handles DST automatically (EST = UTC-5, EDT = UTC-4)
  const options = { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' } as const;
  const formatter = new Intl.DateTimeFormat('en-US', options);
  const parts = formatter.formatToParts(now);

  // formatToParts returns 2-digit padded values
  const y = parts.find(p => p.type === 'year')?.value ?? '1970';
  const m = parts.find(p => p.type === 'month')?.value ?? '01';
  const d = parts.find(p => p.type === 'day')?.value ?? '01';

  // `new Date('YYYY-MM-DD')` parses as UTC midnight per ECMAScript spec
  return new Date(`${y}-${m}-${d}`);
};

export const getEasternTimeISO = (now: Date = new Date()): string => {
   const date = getEasternTimeDate(now);
   // Return YYYY-MM-DD
   return date.toISOString().split('T')[0];
};

// Format a Date to YYYY-MM-DD using its local-time fields. Use this when the
// Date came from a local-time constructor (e.g. `new Date(y, m, d)`) where
// toISOString() would shift the result by the user's UTC offset.
export const formatLocalISO = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/**
 * Days in office from the term's first day through `todayISO` (YYYY-MM-DD),
 * counting both: 1 on the first day. The share of days at a golf club divides
 * by this, so a golf day logged today is in both numbers, and it matches the
 * calendar ribbon, which draws every day from the first through today.
 */
export const daysInOfficeThrough = (termStartISO: string, todayISO: string): number =>
  Math.max(
    1,
    Math.round((Date.parse(`${todayISO}T00:00:00Z`) - Date.parse(`${termStartISO}T00:00:00Z`)) / 86_400_000) + 1
  );

const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

// Render a YYYY-MM-DD string as e.g. "Jan 5, 2025" without timezone shifting.
export const formatShortDate = (dateString: string): string => {
  const [year, month, day] = dateString.split('-');
  return `${MONTH_NAMES_SHORT[parseInt(month, 10) - 1]} ${parseInt(day, 10)}, ${year}`;
};
