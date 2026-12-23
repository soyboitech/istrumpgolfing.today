// utils/calendar.ts
//
// Pure helpers for reading the Factbase / Roll Call presidential calendar
// (data/rollcall_calendar.json, downloaded by scripts/fetch-calendar.sh and not
// committed). The sync script, the stats build and the tests all go through
// these functions, so every consumer applies the same rules about which rows
// count as evidence that something happened.
//
// Conventions of the upstream data that these rules rely on:
// - `date` is the Eastern Time calendar date and `time` is "HH:MM:SS" Eastern
//   Time, even when the president is abroad or on the West Coast. Those rows
//   carry a "[5:06 PM Local]" style note in `details`.
// - Rows whose `details` begin with "TBD" are forecast placeholders from the
//   White House's advance schedule; rows beginning "CANCELLED" were scheduled
//   and then called off. Neither is evidence that anything happened, and
//   their `location` is sometimes wrong: "TBD: The President arrives
//   Sterling, Virginia" has been filed under the Bedminster club.
// - Some rows keep the scheduled time in `time` and give the actual time in a
//   note, e.g. "[6:23 PM Actual]".
// - `type` separates what the travelling press pool logged ("Pool Report
//   Schedule") from the White House's published schedule ("President
//   Schedule"). The schedule for a day is usually posted the evening before,
//   with clock times ("08:00 Executive Time" at a club), so on the day itself
//   only pool rows (or schedule rows annotated "[... Actual]") show that
//   something happened.

import { GolfLocation, type VisitEvidence, type VisitKind } from '../types';

export interface CalendarRow {
  date: string;
  time: string | null;
  details: string | null;
  location: string | null;
  /** "Pool Report Schedule", "President Schedule" or "Briefing Schedule". */
  type?: string | null;
}

/** What the sync keeps from the calendar (data/calendar-summary.json). */
export interface CalendarSummary {
  /** The newest date in the calendar (YYYY-MM-DD): an older download is stale. */
  latestDate: string;
  /** Dates the calendar alone makes golf days (deriveGolfDays), oldest first. */
  golfDates: string[];
}

/** A moment on the Eastern Time clock. */
export interface EtMoment {
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM:SS */
  time: string;
}

/** The Eastern Time date and time of `instant` (default: now). */
export const toEtMoment = (instant: Date = new Date()): EtMoment => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}:${get('second')}`,
  };
};

/** Add `days` to a YYYY-MM-DD date. */
export const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export const daysBetween = (from: string, to: string): number =>
  Math.round(
    (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000
  );

const PLACEHOLDER = /^\s*(TBD|CANCELL?ED|POSTPONED)\b/i;

/** Forecast ("TBD ...") or cancelled rows: never evidence of anything. */
export const isPlaceholderRow = (row: Pick<CalendarRow, 'details'>): boolean =>
  PLACEHOLDER.test(row.details ?? '');

/**
 * A row the press pool logged, or a schedule row whose note gives the actual
 * time ("[Actual: 3:20 PM]"). A note that gives no time ("[Actual: Sometime
 * after 3:51 PM. No pool arrival time]") does not make it one.
 */
export const isPoolRow = (row: Pick<CalendarRow, 'type' | 'details'>): boolean =>
  /pool report/i.test(row.type ?? '') || actualNoteMinutes(row.details ?? '') !== null;

/**
 * True when the row records something that has happened by `now`:
 * - it has a clock time and is not a forecast placeholder or a cancellation;
 * - it is not dated after today;
 * - if dated today, it is a pool row (see isPoolRow) timed no later than now.
 *   The schedule for today was published in advance, so a schedule row is
 *   only a plan until the day is over.
 * Rows from earlier days count whether pool or schedule; evidence records
 * which (VisitEvidence.pool, VisitEvidence.scheduleTimes). A logged row puts
 * him at a club only if it is about him: see isPresenceRow and wasPresent.
 */
export const isLoggedRow = (row: CalendarRow, now: EtMoment): boolean => {
  if (!row.time || isPlaceholderRow(row)) return false;
  if (row.date > now.date) return false;
  if (row.date === now.date) return isPoolRow(row) && row.time <= now.time;
  return true;
};

const hhmmToMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  return h * 60 + m;
};

export const minutesToHhmm = (minutes: number): string => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

// The actual time, in the calendar's formats: "[6:26 PM Actual]" and, from
// mid-2025, "[Actual: 3:20 PM]", "[Actual: Approximately 3:45 PM]" and
// "[7:00 PM Local; Actual Start: 7:19 PM Local]". Not "[Actual: Sometime after
// 3:51 PM]", which gives no time (see LOWER_BOUND).
const ACTUAL_TIME =
  /(\d{1,2}):(\d{2})\s*([AP])\.?M\.?\s+Actual\b|\bActual(?:\s+start)?:?\s*(?:approximately\s+|approx\.?\s+)?(\d{1,2}):(\d{2})\s*([AP])\.?M\b/i;
// "[Actual: Sometime after 3:51 PM]": not before then.
const LOWER_BOUND = /\bActual:?\s*sometime after\s+(\d{1,2}):(\d{2})\s*([AP])\.?M\b/i;
const LOCAL_TIME = /(\d{1,2}):(\d{2})\s*([AP])\.?M\.?\s+Local\b/i;

const clockMinutes = (hours: string, minutes: string, meridiem: string): number =>
  (parseInt(hours, 10) % 12) * 60 + parseInt(minutes, 10) + (meridiem.toUpperCase() === 'P' ? 720 : 0);

/** `minutes` moved by whole days to within 12 hours of `near`. */
const nearest = (minutes: number, near: number): number => {
  let m = minutes;
  while (near - m > 720) m += 1440;
  while (m - near > 720) m -= 1440;
  return m;
};

/** The actual time a row's note gives, in minutes on the clock the note uses. */
const actualNoteMinutes = (details: string): number | null => {
  const m = ACTUAL_TIME.exec(details);
  if (!m) return null;
  return clockMinutes(m[1] ?? m[4], m[2] ?? m[5], m[3] ?? m[6]);
};

/**
 * A time from a row's note, in minutes Eastern Time near the scheduled time.
 * Rows abroad or out West give their times on the local clock ("[8:20 PM
 * Local; 9:34 PM Actual]"): the local time against the Eastern `time` gives
 * the offset. Null when the note is local but gives no local clock time
 * ("[CDT Local]").
 */
const noteToEastern = (noteMinutes: number, details: string, scheduled: number): number | null => {
  if (/\bLocal\b/i.test(details)) {
    const local = LOCAL_TIME.exec(details);
    if (!local) return null;
    const offset = nearest(clockMinutes(local[1], local[2], local[3]) - scheduled, 0);
    return nearest(noteMinutes - offset, scheduled);
  }
  // An actual time on the other side of midnight from the scheduled one.
  return nearest(noteMinutes, scheduled);
};

/**
 * Minutes after midnight Eastern Time at which the row happened. Prefers an
 * actual time noted on the row ("[6:23 PM Actual]") over the scheduled
 * `time`. A note that says only "sometime after" a time moves a planned time
 * that is earlier up to it. Returns null for untimed rows.
 */
export const effectiveMinutes = (row: CalendarRow): number | null => {
  if (!row.time) return null;
  const scheduled = hhmmToMinutes(row.time);
  const details = row.details ?? '';
  const actual = actualNoteMinutes(details);
  if (actual !== null) return noteToEastern(actual, details, scheduled) ?? scheduled;
  const bound = LOWER_BOUND.exec(details);
  if (bound) {
    const after = noteToEastern(clockMinutes(bound[1], bound[2], bound[3]), details, scheduled);
    if (after !== null) return Math.max(after, scheduled);
  }
  return scheduled;
};

/**
 * True when the row's time is the one the press pool logged: a pool report,
 * or a schedule row whose note gives the actual time. A schedule row's own
 * time is when the event was planned.
 */
const hasLoggedTime = (row: CalendarRow): boolean => isPoolRow(row);

// ---------------------------------------------------------------------------
// Venues
// ---------------------------------------------------------------------------

const GOLF_VENUE = /golf\s+(club|links|course)/i;
// Turnberry's location string doesn't contain "golf club/links".
const EXTRA_GOLF_VENUES = ['Trump Turnberry'];

/**
 * A golf venue by name. Only these create golf days automatically. Doral is
 * deliberately not one: it is a resort that hosts retreats and summits, and
 * its calendar name ("Trump National Doral Miami") does not say golf, so Doral
 * days are counted only when an independent source reports golf.
 */
export const isGolfVenue = (loc: unknown): loc is string =>
  typeof loc === 'string' &&
  (GOLF_VENUE.test(loc) || EXTRA_GOLF_VENUES.some((v) => loc.includes(v)));

const OTHER_CLUB_VENUES = [/Trump National Doral/i];

/** Golf venues plus Trump resorts with courses; used to describe a counted day. */
export const isClubVenue = (loc: unknown): loc is string =>
  isGolfVenue(loc) || (typeof loc === 'string' && OTHER_CLUB_VENUES.some((p) => p.test(loc)));

/**
 * Calendar venue name -> display label. Golf venues only: a day is labelled
 * from the club it was logged at, never from another stop that day. A golf
 * venue missing here makes the sync fail loudly rather than mis-cost the day.
 */
export const VENUE_LABELS: Record<string, GolfLocation> = {
  'Trump International Golf Club West Palm Beach': GolfLocation.WEST_PALM,
  'Trump National Golf Club Jupiter': GolfLocation.JUPITER_FL,
  'Trump National Doral Miami': GolfLocation.DORAL_FL,
  'Trump National Golf Club Bedminster': GolfLocation.BEDMINSTER,
  'Trump National Golf Club Washington DC': GolfLocation.WASHINGTON_DC,
  'East Potomac Golf Links': GolfLocation.WASHINGTON_DC,
  'Trump National Golf Club Los Angeles': GolfLocation.LOS_ANGELES,
  'Trump Turnberry, Girvan, Scotland': GolfLocation.SCOTLAND,
  'Trump International Golf Links Aberdeen': GolfLocation.SCOTLAND,
  'Trump International Golf Links and Hotel Ireland': GolfLocation.IRELAND,
};

// Rollcall spells the same venue several ways over time: with or without a
// trailing town (", Doonbeg"), with "&" or "and", with stray double spaces.
const normalizeVenue = (loc: string): string =>
  loc
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// Longest key first, so a more specific venue wins over a shorter prefix of it.
const NORMALIZED_VENUES: Array<[string, GolfLocation]> = Object.entries(VENUE_LABELS)
  .map(([key, value]): [string, GolfLocation] => [normalizeVenue(key), value])
  .sort((a, b) => b[0].length - a[0].length);

/** Display label for a calendar venue, or null if the venue is not mapped. */
export const resolveLocation = (venue: string): GolfLocation | null => {
  const exact = VENUE_LABELS[venue];
  if (exact) return exact;
  const normalized = normalizeVenue(venue);
  const match = NORMALIZED_VENUES.find(
    ([key]) => normalized === key || normalized.startsWith(`${key} `)
  );
  return match ? match[1] : null;
};

const sameVenue = (a: string | null, b: string): boolean => {
  if (!a) return false;
  if (a === b) return true;
  const na = normalizeVenue(a);
  const nb = normalizeVenue(b);
  return na === nb || na.startsWith(`${nb} `) || nb.startsWith(`${na} `);
};

// "arrives at X [for|via|...]" and "departs X [for|en route|to] Y".
export const ARRIVAL_PLACE = /\barriv(?:e|es|ed)\s+(?:at\s+)?(.+?)(?:\s+(?:for|to|from|via|with)\b|\s*\[|$)/i;
const DEPARTURE_PLACE = /\bdepart(?:s|ed)?\s+(.+?)(?:\s+(?:for|en route|to)\b|\s*\[|$)/i;

/**
 * Where a row happened. Usually its `location`, but the calendar sometimes
 * files a whole outing under the place it started from: on 2026-04-05
 * "arrives at Trump National Golf Club Washington DC" is located at the White
 * House. When the location is not a club and the row is an arrival at, or a
 * departure from, a golf venue named in VENUE_LABELS, that venue is used.
 */
export const rowVenue = (row: Pick<CalendarRow, 'location' | 'details'>): string | null => {
  const location = row.location;
  if (isClubVenue(location)) return location;
  const details = row.details ?? '';
  const match = ARRIVAL_PLACE.exec(details) ?? DEPARTURE_PLACE.exec(details);
  if (match) {
    const named = canonicalVenue(match[1]);
    if (named) return named;
  }
  return location;
};

/** The VENUE_LABELS key for a venue name, or null if it is not one. */
const canonicalVenue = (name: string): string | null => {
  const normalized = normalizeVenue(name);
  const key = Object.keys(VENUE_LABELS)
    .sort((a, b) => b.length - a.length)
    .find((k) => {
      const nk = normalizeVenue(k);
      return normalized === nk || normalized.startsWith(`${nk} `);
    });
  return key ?? null;
};

// Properties where he sleeps on site, so a day there can be an overnight stay
// rather than a visit.
const RESIDENTIAL_VENUE = /Bedminster|Turnberry|Aberdeen|Hotel Ireland|Doonbeg|Doral/i;
export const isResidentialVenue = (venue: string): boolean => RESIDENTIAL_VENUE.test(venue);

// Offset of the venue's local clock from Eastern Time, in minutes.
const LOCAL_OFFSETS: Array<[RegExp, number]> = [
  [/Scotland|Turnberry|Aberdeen|Ireland|Doonbeg/i, 300],
  [/Los Angeles|Las Vegas|California|Nevada/i, -180],
];
export const localOffsetMinutes = (venue: string): number =>
  LOCAL_OFFSETS.find(([pattern]) => pattern.test(venue))?.[1] ?? 0;

// ---------------------------------------------------------------------------
// Visit evidence
// ---------------------------------------------------------------------------

/** A first arrival at or after this local time is an evening visit. */
export const DAYTIME_CUTOFF_MINUTES = 15 * 60;
/** Minimum logged stay for a daytime visit. */
export const MIN_DAYTIME_HOURS = 2.5;
/**
 * Rows before 5 AM local time belong to the night before: an arrival then
 * ends the previous day's travel (a late-night return), and a departure ends
 * the previous evening's visit. Neither puts him at a club on the new date.
 */
export const NIGHT_BOUNDARY_MINUTES = 5 * 60;

// "arrives at X", or a stop there: on 2026-06-28 the pool logged "The
// President stops at East Potomac Golf Links" when he got there. Not a
// departure "with stops at different sites" or from "the refueling stop at".
const ARRIVE = /\barriv(e|es|ed)\b|^(?!.*\bdepart(s|ed)?\b).*\bstops?\s+(at|by)\b/i;
const PRESIDENT_SUBJECT = /^\W*(the\s+)?president\b/i;
const DEPART = /\bdepart(s|ed)?\b/i;
// "plays golf", "golfs with", "arrives ... for golf with", "to play golf with".
// Not "arrives at the first tee": on 2026-09-13 that was the Irish Open's
// final round, where he presented the trophy.
const GOLF_PLAY = /\bplays? golf\b|\bgolfs\b|\b(for )?golf with\b|\bround of golf\b/i;

// Rows that are not about him: the press office's lids, the pool's call
// times, aides briefing reporters. The press office files a lid under where
// he is heading, sometimes hours before he gets there.
const LOGISTICS =
  /white house press office|pool call time|\blid (called|until)\b|\bbriefs? report(?:er)?s\b|\bgaggles?\b|press secretary/i;
// A row about him: "The President ...", one that names him ("Trace
// Gallagher interviews President Trump") or one with him as its object
// ("Sean Hannity interviews The President on the telephone"). Not the Vice
// President, a president of something else, the President's guests, Donald
// Trump Jr., aides, senators or an empty row filed at a club.
const NAMES_HIM = /\b(?:President|Donald|Mr\.?)\s+Trump\b(?!,?\s+Jr\b)|\bthe\s+President\b(?!\s+of\b|['\u2019]s\b)/i;
const isAboutHim = (details: string): boolean => PRESIDENT_SUBJECT.test(details) || NAMES_HIM.test(details);

const isMove = (row: CalendarRow): boolean => {
  const details = row.details ?? '';
  return PRESIDENT_SUBJECT.test(details) && (ARRIVE.test(details) || DEPART.test(details));
};

/**
 * True when the row shows he was at its venue: a row the press pool logged
 * about him (not a lid or a call time), or, from the White House's schedule,
 * a timed arrival, departure or round of golf. A planned event alone
 * ("Executive Time", "a MAGA Inc. Lunch") shows only where he was expected.
 */
export const isPresenceRow = (row: CalendarRow): boolean => {
  const details = row.details ?? '';
  if (LOGISTICS.test(details) || !isAboutHim(details)) return false;
  return isPoolRow(row) || isMove(row) || GOLF_PLAY.test(details);
};

/** True when the row falls in the small hours (before 5 AM local time at `venue`). */
const inSmallHours = (row: CalendarRow, venue: string): boolean =>
  (effectiveMinutes(row) ?? NIGHT_BOUNDARY_MINUTES) + localOffsetMinutes(venue) < NIGHT_BOUNDARY_MINUTES;

const KIND_RANK: Record<VisitKind, number> = {
  daytime: 5,
  stay: 4,
  short: 3,
  arrival: 2,
  evening: 1,
  unlogged: 0,
};

/** Rank used to pick between two venues logged on the same day. */
export const visitKindRank = (kind: VisitKind): number => KIND_RANK[kind];

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** A second departure this soon after the last, with no arrival between, is
 * the same movement logged twice (schedule and pool). */
const DUPLICATE_MOVE_MINUTES = 120;

/** A scheduled arrival or departure this close to one the pool logged is the
 * same movement; the pool's time is kept. */
const SAME_MOVE_MINUTES = 90;

/**
 * Pair arrivals with the departures that follow them. A repeated arrival
 * while he is there keeps the first; a repeated departure keeps the last; a
 * departure with no arrival before it (he started the day there) opens no
 * visit.
 */
const pairVisits = (arrivals: number[], departures: number[]): Array<[number, number]> => {
  const moves = [
    ...arrivals.map((m) => ({ m, arrive: true })),
    ...departures.map((m) => ({ m, arrive: false })),
  ].sort((a, b) => a.m - b.m || Number(a.arrive) - Number(b.arrive));
  const visits: Array<[number, number]> = [];
  let open: number | null = null;
  for (const move of moves) {
    if (move.arrive) {
      if (open === null) open = move.m;
    } else if (open !== null) {
      visits.push([open, move.m]);
      open = null;
    } else {
      const last = visits[visits.length - 1];
      if (last && move.m - last[1] <= DUPLICATE_MOVE_MINUTES) last[1] = move.m;
    }
  }
  return visits;
};

/**
 * Describe what the calendar logs about `venue` on one day. `dayRows` are all
 * calendar rows dated that day (any venue); rows that have not happened by
 * `now` are ignored. `slept` says whether he spent the night before at the
 * venue (see sleptAt). If he did not, rows in the small hours belong to the
 * evening before and say nothing about this day.
 */
export const classifyVisit = (
  dayRows: CalendarRow[],
  venue: string,
  now: EtMoment,
  slept = false
): VisitEvidence => {
  const atVenue = dayRows.filter((r) => sameVenue(rowVenue(r), venue));
  const logged = atVenue.filter((r) => isLoggedRow(r, now) && (slept || !inSmallHours(r, venue)));

  // Golf play is sometimes logged without a time ("plays golf with Eric
  // Trump. No timeframe was provided."); accept those once the day is over.
  const golfLogged = atVenue.some(
    (r) =>
      !isPlaceholderRow(r) &&
      GOLF_PLAY.test(r.details ?? '') &&
      (logged.includes(r) || (!r.time && r.date < now.date))
  );

  if (logged.length === 0) {
    return {
      venue,
      arrival: null,
      departure: null,
      hours: null,
      visits: 0,
      kind: 'unlogged',
      golfLogged,
      pool: false,
      scheduleTimes: false,
    };
  }

  // Times of the arrivals or departures logged at the venue, each marked with
  // whether the press pool logged it. When the schedule and the pool both
  // give the same movement, the pool's time is the one kept.
  const movesOf = (pattern: RegExp): Array<{ m: number; poolTime: boolean }> => {
    const moves = logged
      .filter((r) => isMove(r) && pattern.test(r.details ?? ''))
      .map((r) => ({ m: effectiveMinutes(r), poolTime: hasLoggedTime(r) }))
      .filter((move): move is { m: number; poolTime: boolean } => move.m !== null);
    return moves
      .filter(
        (move) =>
          move.poolTime ||
          !moves.some((other) => other.poolTime && Math.abs(other.m - move.m) <= SAME_MOVE_MINUTES)
      )
      .sort((a, b) => a.m - b.m);
  };
  const arrivalMoves = movesOf(ARRIVE);
  const departureMoves = movesOf(DEPART);
  const timesOf = (moves: Array<{ m: number }>): number[] => moves.map((move) => move.m);
  const poolTimeAt = (moves: Array<{ m: number; poolTime: boolean }>, m: number | null): boolean =>
    m === null || moves.some((move) => move.m === m && move.poolTime);

  // Arrivals in the small hours close the previous day's travel. Judged on
  // the venue's clock: 03:00 ET is 8 AM at Doonbeg.
  const offset = localOffsetMinutes(venue);
  const residential = isResidentialVenue(venue);
  let arrivals = timesOf(arrivalMoves).filter((m) => m + offset >= NIGHT_BOUNDARY_MINUTES);
  // At a resort the day starts there when he spent the night there, or when a
  // row with him as its subject ("The President ...") is logged at the resort
  // before the first row there that has an arrival or a departure. An
  // "arrival" before his first departure is then a move within the property
  // ("arrives at the first tee"), not the start of a visit.
  let startedThere = slept;
  if (residential) {
    const movement = (r: CalendarRow) => ARRIVE.test(r.details ?? '') || DEPART.test(r.details ?? '');
    const firstMovement = Math.min(
      ...logged.filter(movement).map((r) => effectiveMinutes(r) ?? Infinity)
    );
    // Only rows with him as their subject: a press-office lid is filed under
    // where he is heading and can be logged before he gets there.
    startedThere =
      slept ||
      logged.some(
        (r) =>
          PRESIDENT_SUBJECT.test(r.details ?? '') &&
          !movement(r) &&
          (effectiveMinutes(r) ?? Infinity) < firstMovement
      );
    const firstDeparture = Math.min(...timesOf(departureMoves), Infinity);
    if (startedThere) arrivals = arrivals.filter((m) => m > firstDeparture);
  }
  const arrival = arrivals.length > 0 ? arrivals[0] : null;
  const departures = timesOf(departureMoves).filter((m) => arrival === null || m > arrival);
  const departure = arrival !== null && departures.length > 0 ? departures[departures.length - 1] : null;
  const loggedDeparture = departures.length > 0 ? departures[departures.length - 1] : null;
  const shownDeparture = departure ?? loggedDeparture;

  const localArrival = arrival === null ? null : arrival + offset;
  // Hours are summed per visit: on a day with a round and a dinner, the
  // hours back at Mar-a-Lago in between are not hours at the club.
  const visits = pairVisits(arrivals, timesOf(departureMoves));
  const visitHours = (list: Array<[number, number]>) =>
    list.reduce((sum, [from, to]) => sum + (to - from) / 60, 0);
  const hours = visits.length > 0 ? round1(visitHours(visits)) : null;
  const daytimeHours = visitHours(visits.filter(([from]) => from + offset < DAYTIME_CUTOFF_MINUTES));

  let kind: VisitKind;
  if (arrival !== null && departure !== null && localArrival !== null) {
    if (localArrival >= DAYTIME_CUTOFF_MINUTES) kind = 'evening';
    else kind = daytimeHours >= MIN_DAYTIME_HOURS ? 'daytime' : 'short';
  } else if (arrival !== null && localArrival !== null) {
    if (localArrival >= DAYTIME_CUTOFF_MINUTES) kind = residential ? 'arrival' : 'evening';
    else kind = residential ? 'stay' : 'short';
  } else {
    // No arrival of the day's own (none logged, or only ones set aside above).
    // At a resort that is still a day there, except that when the day did not
    // start there (see startedThere), a departure of his logged there makes it
    // a visit whose arrival was not logged. On 2026-12-05 the pool filed his
    // 4:45 PM departure for the White House under Bedminster, after logging him
    // arriving at the Virginia club at 11:09 AM; he reached the White House 35
    // minutes later. A departure filed there can also be him heading there: on
    // 2026-04-11 the schedule filed "departs Kaseya Center en route to Trump
    // National Doral Miami" under Doral, a day that is the Virginia club's
    // either way. With nothing logged there but lids and call times, it is
    // still a day there (Doral, 2025-01-26).
    kind = residential && (startedThere || departureMoves.length === 0) ? 'stay' : 'short';
  }
  // A night at the resort makes the day at least a day there, even if he
  // left in the morning and was logged arriving back in the evening.
  if (slept && residential && KIND_RANK[kind] < KIND_RANK.stay) kind = 'stay';

  return {
    venue,
    arrival: arrival === null ? null : minutesToHhmm(arrival),
    departure: shownDeparture === null ? null : minutesToHhmm(shownDeparture),
    hours,
    visits: visits.length,
    kind,
    golfLogged,
    // Lids and call times are not the pool logging him there.
    pool: logged.some((r) => isPoolRow(r) && isPresenceRow(r)),
    scheduleTimes: !poolTimeAt(arrivalMoves, arrival) || !poolTimeAt(departureMoves, shownDeparture),
  };
};

/** Group rows by date. */
export const rowsByDate = (rows: CalendarRow[]): Map<string, CalendarRow[]> => {
  const byDate = new Map<string, CalendarRow[]>();
  for (const row of rows) {
    if (!row || typeof row.date !== 'string') continue;
    const list = byDate.get(row.date) ?? [];
    list.push(row);
    byDate.set(row.date, list);
  }
  return byDate;
};

export interface DerivedGolfDay {
  date: string;
  /** Venue the day is attributed to. */
  venue: string;
  /** Display label, or null when the venue is not in VENUE_LABELS. */
  location: GolfLocation | null;
  evidence: VisitEvidence;
}

/**
 * Pick the venue that best describes a day with one or more club venues:
 * the strongest visit kind, then a Trump property over a public course, then
 * the earliest logged row. `slept` says whether he spent the night before at
 * a venue (see sleptAt).
 */
export const pickVenue = (
  dayRows: CalendarRow[],
  venues: string[],
  now: EtMoment,
  slept: (venue: string) => boolean = () => false
): { venue: string; evidence: VisitEvidence } | null => {
  const firstTime = (venue: string): string =>
    dayRows
      .filter((r) => sameVenue(rowVenue(r), venue) && isLoggedRow(r, now))
      .map((r) => r.time ?? '99')
      .sort()[0] ?? '99';
  const candidates = venues.map((venue) => ({
    venue,
    evidence: classifyVisit(dayRows, venue, now, slept(venue)),
    trump: /\btrump\b/i.test(venue),
    first: firstTime(venue),
  }));
  candidates.sort(
    (a, b) =>
      KIND_RANK[b.evidence.kind] - KIND_RANK[a.evidence.kind] ||
      Number(b.trump) - Number(a.trump) ||
      a.first.localeCompare(b.first)
  );
  const best = candidates[0];
  return best ? { venue: best.venue, evidence: best.evidence } : null;
};

/** Longest stay looked back over to find where he slept. */
const MAX_STAY_DAYS = 31;

/** A flight for a resort from another time zone followed this soon by any
 * other move was still on its way that night: an overnight flight lands the
 * next morning. Until this long has passed with no move logged after it, the
 * landing may just not be logged yet. */
const IN_TRANSIT_MINUTES = 12 * 60;

// Where a departure is headed: "departs Morristown Municipal Airport for
// Bedminster, NJ", "departs the White House en route Bedminster, NJ [...]".
const DEPARTURE_DESTINATION = /\bdepart(?:s|ed)?\b.*?\s(?:for|en route(?:\s+to)?|to)\s+(.+?)\s*(?:\[|$)/i;
// How a departure names a club resort as where it is headed ("Bedminster,
// New Jersey", "Turnberry, Scotland").
const RESORT_TOWNS = [/\bBedminster\b/i, /\bTurnberry\b/i, /\bAberdeen\b/i, /\bDoonbeg\b/i, /\bDoral\b/i];

/**
 * True when a move of his takes him to `venue`: an arrival there, or a
 * departure headed there that the press pool logged (a planned departure may
 * not have happened that day).
 */
const movesTo = (row: CalendarRow, venue: string): boolean => {
  const details = row.details ?? '';
  if (ARRIVE.test(details)) return sameVenue(rowVenue(row), venue);
  const headed = DEPARTURE_DESTINATION.exec(details)?.[1];
  if (!headed || !isPoolRow(row)) return false;
  return (
    sameVenue(canonicalVenue(headed), venue) ||
    RESORT_TOWNS.some((town) => town.test(headed) && town.test(venue))
  );
};

/** The place a move names: where he arrives, or where he leaves from. */
const placeNamed = (row: CalendarRow): string | null => {
  const details = row.details ?? '';
  const place = (ARRIVE.test(details) ? ARRIVAL_PLACE : DEPARTURE_PLACE).exec(details)?.[1];
  return place ? place.replace(/^the\s+/i, '') : null;
};

/**
 * True when two rows give the same move: both arrivals or both departures,
 * at the same place, by where the row is filed or by the place it names (the
 * schedule filed "departs Kaseya Center en route to Trump National Doral
 * Miami" under Doral).
 */
const sameMove = (a: CalendarRow, b: CalendarRow): boolean =>
  ARRIVE.test(a.details ?? '') === ARRIVE.test(b.details ?? '') &&
  (sameVenue(rowVenue(a), rowVenue(b) ?? '') || sameVenue(placeNamed(a), placeNamed(b) ?? ''));

/**
 * True when he spent the night before `date` at `venue`, a club resort. The
 * last move he made that night decides it: one that takes him there, logged
 * before 5 AM local time on `date` or, failing that, as the last move of the
 * day before.
 * - Moves anywhere count, not just those at the club: on 2026-08-09 he left
 *   Bedminster with nothing logged there; the pool first logged him at
 *   Morristown airport.
 * - A departure the pool logged headed to the resort counts as reaching it.
 *   On 2025-06-20 the pool logged him leaving Morristown airport for
 *   Bedminster at 3:51 PM, and the schedule says only that he arrived
 *   "sometime after" then. A departure from another time zone is a long
 *   flight, and reaches it for the night only if no other move follows
 *   within 12 hours: one that leaves Andrews at night "for Turnberry,
 *   Scotland" lands at Prestwick the next morning. On the current day, with
 *   no move logged after it yet, that waits until 12 hours have passed.
 * When the day before has no move logged, he was still where he slept the
 * night before it, provided the calendar logs him at the club that day.
 */
export const sleptAt = (
  byDate: Map<string, CalendarRow[]>,
  venue: string,
  date: string,
  now: EtMoment
): boolean => {
  if (!isResidentialVenue(venue)) return false;
  const offset = localOffsetMinutes(venue);
  const movesOn = (day: string): Array<{ row: CalendarRow; m: number }> => {
    const moves = (byDate.get(day) ?? [])
      .filter((r) => isLoggedRow(r, now) && isMove(r))
      .map((row) => ({ row, m: effectiveMinutes(row) ?? 0 }));
    // A leg the schedule planned and the pool logged is one move, made when
    // the pool logged it (as in classifyVisit): on 2026-04-11 he reached
    // Miami 83 minutes before the planned time.
    return moves.filter(
      ({ row, m }) =>
        hasLoggedTime(row) ||
        !moves.some(
          (other) =>
            hasLoggedTime(other.row) && sameMove(other.row, row) && Math.abs(other.m - m) <= SAME_MOVE_MINUTES
        )
    );
  };
  // The latest move on `day` wins; between two at the same time, the one
  // listed last. A departure headed to the resort from where it is filed in
  // the resort's time zone (Morristown airport for Bedminster, Prestwick for
  // Turnberry) reaches it. One from another time zone (Andrews for
  // Turnberry) is a long flight: it reaches the resort that night only if
  // his next move comes more than IN_TRANSIT_MINUTES later. Any move sooner
  // means he was still travelling, even his arrival at the resort itself
  // with the landing not logged. With no move logged after it yet, it
  // reaches the resort once that long has passed by `now`: until then the
  // flight may be in the air.
  const endsHere = (moves: Array<{ row: CalendarRow; m: number }>, day: string): boolean => {
    const last = moves.reduce((a, b) => (b.m >= a.m ? b : a));
    if (!movesTo(last.row, venue)) return false;
    if (ARRIVE.test(last.row.details ?? '')) return true;
    if (localOffsetMinutes(rowVenue(last.row) ?? '') === offset) return true;
    const next = [
      ...movesOn(day).filter(({ m }) => m > last.m),
      ...movesOn(addDays(day, 1)).map(({ row, m }) => ({ row, m: m + 1440 })),
    ].sort((a, b) => a.m - b.m)[0];
    const until = next ? next.m : daysBetween(day, now.date) * 1440 + hhmmToMinutes(now.time);
    return until - last.m > IN_TRANSIT_MINUTES;
  };
  // Moves in the small hours of `date` end the night before it.
  const late = movesOn(date).filter(({ m }) => m + offset < NIGHT_BOUNDARY_MINUTES);
  if (late.length > 0) return endsHere(late, date);
  let day = date;
  for (let i = 0; i < MAX_STAY_DAYS; i += 1) {
    day = addDays(day, -1);
    const moves = movesOn(day);
    if (moves.length > 0) return endsHere(moves, day);
    const loggedThere = (byDate.get(day) ?? []).some(
      (r) => sameVenue(rowVenue(r), venue) && isLoggedRow(r, now)
    );
    if (!loggedThere) return false;
  }
  return false;
};

/**
 * True when the calendar shows him at `venue` on `date`: a presence row there
 * (see isPresenceRow), or a night spent there before the day began. A lid or
 * a planned event alone does not put him there: on 2026-10-11 the only row at
 * the Virginia club was the advance schedule's "MAGA Inc. Lunch", with its
 * travel never timed and nothing logged by the pool. Rows in the small hours
 * belong to the evening before: leaving a dinner at the Los Angeles club at
 * 9:35 PM local time (00:35 ET) does not put him there on the new date.
 */
export const wasPresent = (
  byDate: Map<string, CalendarRow[]>,
  venue: string,
  date: string,
  now: EtMoment
): boolean =>
  (byDate.get(date) ?? []).some(
    (r) =>
      sameVenue(rowVenue(r), venue) &&
      isLoggedRow(r, now) &&
      isPresenceRow(r) &&
      !inSmallHours(r, venue)
  ) || sleptAt(byDate, venue, date, now);

/**
 * Days on which the calendar shows him at a golf venue (see isLoggedRow and
 * wasPresent), each with the venue it is attributed to, its label and its
 * evidence. Days before `since` are skipped.
 */
export const deriveGolfDays = (
  rows: CalendarRow[],
  now: EtMoment,
  since = '0000-00-00'
): Map<string, DerivedGolfDay> => {
  const result = new Map<string, DerivedGolfDay>();
  const byDate = rowsByDate(rows);
  byDate.forEach((dayRows, date) => {
    if (date < since) return;
    const venues = Array.from(
      new Set(
        dayRows
          .filter((r) => isLoggedRow(r, now) && isGolfVenue(rowVenue(r)))
          .map((r) => rowVenue(r) as string)
      )
    ).filter((venue) => wasPresent(byDate, venue, date, now));
    if (venues.length === 0) return;
    const picked = pickVenue(dayRows, venues, now, (venue) => sleptAt(byDate, venue, date, now));
    if (!picked) return;
    result.set(date, {
      date,
      venue: picked.venue,
      location: resolveLocation(picked.venue),
      evidence: picked.evidence,
    });
  });
  return result;
};

/**
 * Evidence for a day already in golf-events.json, looking at every club venue
 * including Doral. Returns null when no club venue is logged that day.
 */
export const describeDay = (
  byDate: Map<string, CalendarRow[]>,
  date: string,
  now: EtMoment
): { venue: string; location: GolfLocation | null; evidence: VisitEvidence } | null => {
  const dayRows = byDate.get(date);
  if (!dayRows || dayRows.length === 0) return null;
  const venues = Array.from(
    new Set(
      dayRows
        .filter((r) => isLoggedRow(r, now) && isClubVenue(rowVenue(r)))
        .map((r) => rowVenue(r) as string)
    )
  );
  const picked = pickVenue(dayRows, venues, now, (venue) => sleptAt(byDate, venue, date, now));
  if (!picked) return null;
  return { ...picked, location: resolveLocation(picked.venue) };
};

// ---------------------------------------------------------------------------
// Moves filed under the wrong club
// ---------------------------------------------------------------------------

/** His club in Virginia, outside Washington (labelled Washington, DC). */
const VIRGINIA_CLUB = 'Trump National Golf Club Washington DC';

/** The club the calendar has filed the Virginia club's moves under. */
const BEDMINSTER = 'Trump National Golf Club Bedminster';

// The club's name in a place that names Bedminster: all of the place up to
// "Bedminster", past a leading "the", with "Township" and the state after it.
// The calendar names it "Trump National Golf Club Bedminster", "Bedminster,
// New Jersey" and "Bedminster, NJ".
const BEDMINSTER_NAME =
  /^(the\s+)?.*?\bBedminster\b(?:\s+Township)?(?:,?\s*(?:New Jersey|NJ\b|N\.J\b\.?))?/i;

// Where a place goes on to say more: what he did there, who was with him, how
// he came or went, or where from ("and plays golf", "after golf with ...",
// "via motorcade", ", returning from ...").
const CLAUSE = /,?\s+(?:and|after|with|via|by|aboard|following|joined|returning|where)\b/i;

// What utils/trips.ts reads as New Jersey in an arrival's place, and N.J.
const NEW_JERSEY = /\b(?:Bedminster|Morristown|Newark|New Jersey|N\.?J)\b/i;

// What an arrival's place can start with that is not where he arrived: a word
// in lower case other than "the", "a", "an", "his", "in" and "near", such as
// what he came for or how ("arrives for golf at ...", "arrives back in ...",
// "arrives with ..."). The place, if any, follows (PLACE_AFTER). The calendar
// starts an arrival's place in lower case only with "the", "a", "his"
// ("arrives at his hotel"), "in" ("arrives in Davos, Switzerland") and "near".
const NOT_AN_ARRIVAL_PLACE = /^(?!(?:the|an?|his|in|near)\b)[a-z]/;

// Where the place starts after such a word: after whichever comes first, "at"
// or "in" before a name ("arrives back in Bedminster, NJ after a stop at ...",
// not "with his family in tow").
const PLACE_AFTER = /\b(?:at|in(?=\s+\p{Lu}))\s+(\S.*)$/u;

// What a departure's place can start with that is not where he left: where he
// left for ("departs for The White House", "departs en route to ..."), how, by
// "via", "by" or "aboard" ("departs via motorcade", "departs aboard Marine
// One"), or with whom ("departs with ..."), even where a "from" follows. Any
// other word is read as a place ("departs on a different plane from ...").
// Lower case, as the calendar writes them, so a place's own name ("To Kalon
// Vineyard") is read.
const NOT_A_PLACE = /^(?:for|en route|to|via|by|aboard|with)\b/;

// Other names the calendar has given the Virginia club, after normalizeVenue:
// "Trump National Golf Club Washington, D.C.", "Trump National Golf Club
// D.C." and "Trump National Golf Club" on the 2025 schedule, "his golf club"
// ("his golf club in Potomac Falls, VA") in the pool's reports, and its town
// in forecasts ("Sterling, Virginia").
const VIRGINIA_CLUB_NAME =
  /^(?:(?:his golf club|trump national golf club(?: washington)?(?: d ?c)?)(?: in (?:sterling|potomac falls)(?: virginia| va)?)?|(?:sterling|potomac falls)(?: virginia| va)?)$/;

/**
 * True when a place a move names is the Virginia club: its name, past a
 * leading "the" or "in" and up to what the place goes on to say (CLAUSE).
 */
const namesVirginiaClub = (place: string): boolean => {
  const name = place.replace(/^(?:the|in)\s+/i, '').split(CLAUSE)[0];
  return canonicalVenue(name) === VIRGINIA_CLUB || VIRGINIA_CLUB_NAME.test(normalizeVenue(name));
};

/**
 * True when a place a move names (movePlace, undefined for none) names
 * Bedminster, is the Virginia club or is no place at all: a move that can have
 * been at the Virginia club.
 */
const namesNoOtherPlace = (place: string | undefined): boolean =>
  place === undefined || /\bBedminster\b/i.test(place) || namesVirginiaClub(place);

/** A place a move names, and where it starts in the row's text. */
interface MovePlace {
  place: string;
  start: number;
}

/**
 * The place a move says he arrived at or left, or null when it names none:
 * what ARRIVAL_PLACE or DEPARTURE_PLACE catch, past a note in brackets
 * ("departs [2:20 PM Actual] ..."), the "to" of "arrives to The White House"
 * and the "from" of "departs from ...". Where an arrival's starts as
 * NOT_AN_ARRIVAL_PLACE says, its place is what follows PLACE_AFTER ("arrives
 * for golf at ...", "arrives [10:24 AM Actual] at ...", "arrives back in
 * Bedminster, NJ") or, with neither, all of it if it names Bedminster, so
 * that the name is replaced; where a departure's starts as NOT_A_PLACE says,
 * it names none. A stop's place is not read: left under Bedminster, a stop on
 * his way to the Virginia club ("stops at East Potomac Golf Links") would
 * make the day a Bedminster one.
 */
const movePlace = (details: string, arrival: boolean): MovePlace | null => {
  const named = (arrival ? ARRIVAL_PLACE : DEPARTURE_PLACE).exec(details);
  if (!named) return null;
  const end = details.indexOf(named[1], named.index) + named[1].length;
  let place = named[1].replace(/^\[[^\]]*\]\s*/, '');
  if (arrival) {
    place = place.replace(/^to\s+/, '');
    if (NOT_AN_ARRIVAL_PLACE.test(place)) {
      place = PLACE_AFTER.exec(place)?.[1] ?? (/\bBedminster\b/i.test(place) ? place : '');
    }
  } else {
    place = place.replace(/^from\s+/, '');
    if (NOT_A_PLACE.test(place)) place = '';
  }
  return place ? { place, start: end - place.length } : null;
};

/**
 * The row's text with the Virginia club's name for the club's name in the
 * place it names (`named`, a place that names Bedminster). The rest of the
 * text is kept, and so is what the place goes on to say (CLAUSE), but not
 * what still names New Jersey (NEW_JERSEY): before what the place goes on to
 * say ("Trump National Golf Club Bedminster in Bedminster, New Jersey"), and
 * in an arrival, whose place utils/trips.ts reads for where he spent the
 * night, after it too.
 */
const renameBedminster = (details: string, named: MovePlace, arrival: boolean): string => {
  const { place, start } = named;
  const name = BEDMINSTER_NAME.exec(place);
  const rest = name ? place.slice(name[0].length) : '';
  const clause = rest.search(CLAUSE);
  const where = clause < 0 ? rest : rest.slice(0, clause);
  const said = clause < 0 ? '' : rest.slice(clause);
  const renamed =
    (name?.[1] ?? '') +
    VIRGINIA_CLUB +
    (NEW_JERSEY.test(where) ? '' : where) +
    (arrival && NEW_JERSEY.test(said) ? '' : said);
  return details.slice(0, start) + renamed + details.slice(start + place.length);
};

/**
 * A move filed under Bedminster that the press pool logged this soon after he
 * left the White House, or this soon before he got back, cannot have been at
 * Bedminster. In the calendar as of December 2026 the pool logged him reaching
 * the Virginia club 13 to 75 minutes after he left the White House (all but
 * two within 45) and back at the White House 17 to 42 minutes after he left
 * the club. Trips between the White House and Bedminster are flights, with
 * legs logged at the airports in between, and took at least 91 minutes.
 */
export const DRIVE_MINUTES = 50;

/** A row's minute counted from 2000-01-01, so that moves on different days sort together. */
const absoluteMinutes = (row: CalendarRow): number | null => {
  const minutes = effectiveMinutes(row);
  return minutes === null ? null : daysBetween('2000-01-01', row.date) * 1440 + minutes;
};

/**
 * True when a move of his has him leaving or reaching the White House: the
 * place it names (movePlace), up to a comma or what the place goes on to say
 * (CLAUSE), is the White House ("arrives back at the White House", "departs
 * from The White House via motorcade ...").
 */
const atWhiteHouse = (row: CalendarRow): boolean => {
  const details = row.details ?? '';
  const place = movePlace(details, ARRIVE.test(details))?.place ?? '';
  return /^(?:the\s+)?white house$/i.test(place.split(CLAUSE)[0].split(',')[0]);
};

/**
 * The calendar with each move it files under Bedminster that cannot have been
 * there refiled under the Virginia club: an arrival the press pool logged at
 * most DRIVE_MINUTES after his departure from the White House, and a
 * departure it logged at most DRIVE_MINUTES before his arrival back there.
 * The White House move must be the move of his logged just before the arrival
 * or just after the departure, past any copy of the same move: a move the
 * same way, filed under Bedminster or naming the same place (sameMove) or
 * filed, correctly, under the Virginia club, that names Bedminster, the
 * Virginia club or no place (namesNoOtherPlace). A move that names another
 * place, the White House among them, is never looked past. A stop's place is
 * not read (movePlace), so a stop filed under either club counts as an
 * arrival there: looked past before an arrival, not after a departure. A move
 * logged at the same minute as the White House one is left alone.
 * Factbase filed the pool's moves at the Virginia club under Bedminster on
 * 2026-07-25, 07-26, 10-03, 10-04, 10-12 and 12-05, and corrected the first
 * five 5 to 25 days later: on 2026-10-04 the pool logged him leaving the White
 * House for the Virginia club at 9:48 AM, and Factbase filed his arrival, 36
 * minutes later, under Bedminster.
 *
 * Only moves the press pool timed (isPoolRow) and that have happened by `now`
 * (isLoggedRow) count, the moves next to it included: a schedule row's time is
 * only a plan. A row that says he arrived at or left a place other than
 * Bedminster or the Virginia club (movePlace, namesNoOtherPlace) is left
 * alone; one that names no place is not, and nor is a stop, whatever it
 * names. Where the refiled row's place names Bedminster, the row names the
 * Virginia club instead, as Factbase's own corrections do ("departs Trump
 * National Golf Club Washington DC en route to The White House"), and keeps
 * the rest of its text but what else in the place names New Jersey
 * (renameBedminster). A stop's text is left as it is.
 * The calendar file itself is left as Factbase published it.
 */
export const refileDrives = (rows: CalendarRow[], now: EtMoment): CalendarRow[] => {
  const moves = rows
    .map((row, index) => {
      const timed = row && isLoggedRow(row, now) && isMove(row) && hasLoggedTime(row);
      return { row, index, at: timed ? absoluteMinutes(row) : null };
    })
    .filter((move): move is { row: CalendarRow; index: number; at: number } => move.at !== null)
    .sort((a, b) => a.at - b.at || a.index - b.index);
  const refiled = new Map<number, CalendarRow>();
  moves.forEach((move, i) => {
    const details = move.row.details ?? '';
    const arrival = ARRIVE.test(details);
    if (arrival === DEPART.test(details) || !sameVenue(rowVenue(move.row), BEDMINSTER)) return;
    const named = movePlace(details, arrival);
    if (!namesNoOtherPlace(named?.place)) return;
    // The move next to it: the one before an arrival, the one after a
    // departure, past any copy of this one.
    const repeats = (other: CalendarRow): boolean => {
      const otherDetails = other.details ?? '';
      if (ARRIVE.test(otherDetails) !== arrival) return false;
      if (!sameMove(other, move.row) && !sameVenue(rowVenue(other), VIRGINIA_CLUB)) return false;
      return namesNoOtherPlace(movePlace(otherDetails, arrival)?.place);
    };
    const step = arrival ? -1 : 1;
    let j = i + step;
    while (moves[j] && repeats(moves[j].row)) j += step;
    const other = moves[j];
    if (!other || !atWhiteHouse(other.row)) return;
    if (ARRIVE.test(other.row.details ?? '') === arrival) return;
    const gap = Math.abs(other.at - move.at);
    if (gap === 0 || gap > DRIVE_MINUTES) return;
    refiled.set(move.index, {
      ...move.row,
      location: VIRGINIA_CLUB,
      // Only the place is renamed: the rest of the row can say he played golf
      // ("arrives at ... Bedminster and plays golf with ...").
      details:
        named && /\bBedminster\b/i.test(named.place)
          ? renameBedminster(details, named, arrival)
          : details,
    });
  });
  return refiled.size === 0 ? rows : rows.map((row, index) => refiled.get(index) ?? row);
};
