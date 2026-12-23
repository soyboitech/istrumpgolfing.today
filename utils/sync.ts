// utils/sync.ts
//
// The rules that turn the presidential calendar into golf-events.json. Pure
// (no file or clock access) so the tests can run them on fixed inputs;
// scripts/sync-golf-dates.ts does the reading and writing.
//
// Rules, in order:
// 1. Only rows that have happened count (utils/calendar.ts isLoggedRow): a
//    row needs a clock time, must not be a "TBD" forecast or a cancellation,
//    and must not be dated after today or timed later today (Eastern Time).
// 2. A golf day is a date with such a row at a golf venue, when the calendar
//    shows him there (utils/calendar.ts wasPresent): a row the press pool
//    logged about him, a timed arrival or departure on the White House's
//    schedule, or a night spent at the club resort. A lid, a call time or a
//    planned event alone is not enough. The label comes from that venue and
//    nothing else. An unmapped venue is reported and the day skipped; it
//    never borrows another location logged that day.
// 3. Days whose source is the calendar (a Factbase / Roll Call URL) are
//    re-derived on every run: the label follows the venue the calendar logs
//    now, and the day is dropped when the calendar no longer supports it.
//    Factbase sometimes files a row under the wrong venue for days or weeks
//    before correcting it. One such error is undone before Factbase corrects
//    it: a move filed under Bedminster that the press pool logged too soon
//    after he left the White House, or too soon before he got back, to have
//    been there counts at the Virginia club (utils/calendar.ts refileDrives).
// 4. Days with an independent source URL were added by hand and are never
//    changed automatically. A disagreement with the calendar is reported.
// 5. Every day carries an `evidence` block describing what the calendar logs.

import type { VisitEvidence } from '../types';
import {
  addDays,
  deriveGolfDays,
  describeDay,
  refileDrives,
  rowsByDate,
  type CalendarRow,
  type EtMoment,
} from './calendar';
import { isCalendarUrl } from './evidence';

export { isCalendarUrl };

export const CALENDAR_URL = 'https://rollcall.com/factbase/trump/topic/calendar';

export interface StoredEvent {
  location: string;
  url: string;
  type: string;
  evidence?: VisitEvidence;
}

export type StoredEvents = Record<string, StoredEvent>;

export type ChangeAction = 'added' | 'removed' | 'relabelled';

export interface Change {
  date: string;
  action: ChangeAction;
  /** Previous label (removed, relabelled). */
  from?: string;
  /** New label (added, relabelled). */
  to?: string;
  reason: string;
}

export interface SyncResult {
  events: StoredEvents;
  changes: Change[];
  /** Golf venues with no entry in VENUE_LABELS; these days were not added or relabelled. */
  skipped: Array<{ date: string; venue: string }>;
  /** Hand-curated days whose label disagrees with the venue the calendar logs. */
  mismatches: Array<{ date: string; label: string; venue: string; expected: string | null }>;
  /** Hand-curated days with no club visit at all logged in the calendar. */
  uncorroborated: string[];
}

const UNLOGGED: VisitEvidence = {
  venue: null,
  arrival: null,
  departure: null,
  hours: null,
  visits: 0,
  kind: 'unlogged',
  golfLogged: false,
  pool: false,
  scheduleTimes: false,
};

/** Events sorted newest first, with keys in a stable order. */
export const sortEvents = (events: StoredEvents): StoredEvents => {
  const sorted: StoredEvents = {};
  for (const date of Object.keys(events).sort((a, b) => b.localeCompare(a))) {
    const { location, url, type, evidence } = events[date];
    sorted[date] = evidence ? { location, url, type, evidence } : { location, url, type };
  }
  return sorted;
};

export const syncGolfDays = (
  rows: CalendarRow[],
  current: StoredEvents,
  now: EtMoment,
  termStart: string
): SyncResult => {
  const filed = refileDrives(rows, now);
  const derived = deriveGolfDays(filed, now, termStart);
  const byDate = rowsByDate(filed);

  const events: StoredEvents = {};
  const changes: Change[] = [];
  const skipped: SyncResult['skipped'] = [];
  const mismatches: SyncResult['mismatches'] = [];
  const uncorroborated: string[] = [];

  for (const [date, event] of Object.entries(current)) {
    const fromCalendar = isCalendarUrl(event.url);
    const day = derived.get(date);

    if (day) {
      let location = event.location;
      if (day.location === null) {
        skipped.push({ date, venue: day.venue });
      } else if (day.location !== event.location) {
        if (fromCalendar) {
          changes.push({
            date,
            action: 'relabelled',
            from: event.location,
            to: day.location,
            reason: `calendar logs ${day.venue}`,
          });
          location = day.location;
        } else {
          mismatches.push({ date, label: event.location, venue: day.venue, expected: day.location });
        }
      }
      events[date] = { ...event, location, evidence: day.evidence };
      continue;
    }

    if (fromCalendar) {
      changes.push({
        date,
        action: 'removed',
        from: event.location,
        reason:
          date > now.date
            ? 'date has not happened yet'
            : 'the calendar does not show him at a golf venue: no pool report, timed arrival or departure, or night there',
      });
      continue;
    }

    // A hand-curated day the calendar does not log at a golf venue: describe
    // what it does log (Doral counts as a club here) and keep the day.
    const described = describeDay(byDate, date, now);
    if (!described) uncorroborated.push(date);
    if (described?.location && described.location !== event.location) {
      mismatches.push({
        date,
        label: event.location,
        venue: described.venue,
        expected: described.location,
      });
    }
    events[date] = { ...event, evidence: described?.evidence ?? UNLOGGED };
  }

  derived.forEach((day, date) => {
    if (date in current) return;
    if (day.location === null) {
      skipped.push({ date, venue: day.venue });
      return;
    }
    events[date] = {
      location: day.location,
      url: CALENDAR_URL,
      type: 'golf',
      evidence: day.evidence,
    };
    changes.push({ date, action: 'added', to: day.location, reason: `calendar logs ${day.venue}` });
  });

  changes.sort((a, b) => b.date.localeCompare(a.date));
  return { events: sortEvents(events), changes, skipped, mismatches, uncorroborated };
};

/** More removals than this in one run stop the sync (see planSyncRun). */
export const MAX_REMOVALS = 5;

export interface SyncPlan {
  /** Write golf-events.json, trips.json and the corrections log. */
  write: boolean;
  /** True when the run would remove more than MAX_REMOVALS days. */
  tooManyRemovals: boolean;
  /** 1 when a golf venue is unmapped or too many days would be removed. */
  exitCode: 0 | 1;
}

/**
 * What a sync run does with its result. More than MAX_REMOVALS removals in
 * one run usually means a broken calendar download, so nothing is written
 * unless the run allows it. An unmapped golf venue fails the run, so the
 * scheduled job stops visibly instead of publishing a mislabelled day.
 */
export const planSyncRun = (
  result: Pick<SyncResult, 'changes' | 'skipped'>,
  options: { dryRun: boolean; allowMassRemoval: boolean }
): SyncPlan => {
  const removals = result.changes.filter((c) => c.action === 'removed').length;
  const tooManyRemovals = removals > MAX_REMOVALS && !options.allowMassRemoval;
  return {
    write: !options.dryRun && !tooManyRemovals,
    tooManyRemovals,
    exitCode: result.skipped.length > 0 || tooManyRemovals ? 1 : 0,
  };
};

/** Days added more than this long after the date are logged as corrections. */
export const LATE_ADDITION_DAYS = 7;

/**
 * A change as data/corrections.json records it. The file lists the newest
 * change first, also among changes made on the same date (appendCorrections),
 * so the first entry for a day is its latest.
 */
export interface CorrectionEntry extends Change {
  /** Eastern Time date on which the change was made. */
  changed: string;
}

/**
 * The changes from a run on `today` that go into the corrections log: every
 * removal and relabel, every day added more than LATE_ADDITION_DAYS late, and
 * a day the log last showed as removed, however soon it comes back, so the
 * log's latest entry for a day always matches the data. A day added on or
 * soon after the day itself is the normal course of things, not a correction.
 */
export const changesToLog = (changes: Change[], log: CorrectionEntry[], today: string): CorrectionEntry[] => {
  const lateCutoff = addDays(today, -LATE_ADDITION_DAYS);
  const latest = new Map<string, CorrectionEntry>();
  for (const entry of log) {
    const seen = latest.get(entry.date);
    if (!seen || entry.changed > seen.changed) latest.set(entry.date, entry);
  }
  return changes
    .filter((c) => c.action !== 'added' || c.date < lateCutoff || latest.get(c.date)?.action === 'removed')
    .map((c) => ({ changed: today, ...c }));
};

/**
 * The log with a run's entries added, newest first: by date of change, then
 * by day, and a run's entries ahead of earlier entries from the same date.
 */
export const appendCorrections = (log: CorrectionEntry[], entries: CorrectionEntry[]): CorrectionEntry[] =>
  [...entries, ...log].sort((a, b) => b.changed.localeCompare(a.changed) || b.date.localeCompare(a.date));
