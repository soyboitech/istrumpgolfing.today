/**
 * Sync golf days from data/rollcall_calendar.json into data/golf-events.json,
 * then rebuild data/trips.json and append any corrections (removals, relabels,
 * days added more than a week late and removed days that come back) to
 * data/corrections.json.
 *
 * The calendar itself is not in the repository: download it first with
 * `npm run fetch`. What the site build and the next download need from it goes
 * in data/calendar-summary.json.
 *
 * Usage:
 *   npx tsx scripts/sync-golf-dates.ts            # update the data files
 *   npx tsx scripts/sync-golf-dates.ts --dry-run  # preview only
 *   npx tsx scripts/sync-golf-dates.ts --now=2026-08-04T18:00
 *       # evaluate as if it were this Eastern Time moment (for checking a past run)
 *
 * The rules live in utils/sync.ts (what counts as a golf day and its label)
 * and utils/trips.ts (how days group into trips). In short: only rows that
 * have already happened count (no "TBD" forecasts, no untimed or cancelled
 * rows, nothing later than now), a day is labelled from the golf venue it was
 * logged at and never from another stop, and calendar-sourced days are
 * re-derived on every run so Factbase corrections flow through. A move filed
 * under Bedminster that the press pool logged too soon after he left the White
 * House, or too soon before he got back, to have been there counts at the
 * Virginia club (utils/calendar.ts refileDrives); the run lists each one.
 *
 * Exit code 1 when a golf venue is not in VENUE_LABELS (utils/calendar.ts),
 * or when a run would remove more than MAX_REMOVALS days (a sign of a broken
 * calendar download; pass --allow-mass-removal to override). In the second
 * case nothing is written.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  deriveGolfDays,
  refileDrives,
  toEtMoment,
  type CalendarRow,
  type CalendarSummary,
  type EtMoment,
} from '../utils/calendar';
import {
  appendCorrections,
  changesToLog,
  MAX_REMOVALS,
  planSyncRun,
  syncGolfDays,
  type Change,
  type CorrectionEntry,
  type StoredEvents,
} from '../utils/sync';
import { buildTrips, regionForLabel } from '../utils/trips';
import { runInstant } from '../utils/runClock';

// Kept for existing imports; the implementations live in utils/calendar.ts.
export { isGolfVenue, resolveLocation } from '../utils/calendar';

const TERM_START = '2025-01-20';

const DATA_DIR = path.join(process.cwd(), 'data');
const CALENDAR_PATH = path.join(DATA_DIR, 'rollcall_calendar.json');
const SUMMARY_PATH = path.join(DATA_DIR, 'calendar-summary.json');
const EVENTS_PATH = path.join(DATA_DIR, 'golf-events.json');
const TRIPS_PATH = path.join(DATA_DIR, 'trips.json');
const CORRECTIONS_PATH = path.join(DATA_DIR, 'corrections.json');

const parseNow = (argv: string[]): EtMoment => {
  const arg = argv.find((a) => a.startsWith('--now='));
  if (!arg) return toEtMoment(runInstant());
  const m = /^--now=(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(arg);
  if (!m) throw new Error(`Bad --now value "${arg}"; expected --now=YYYY-MM-DD[THH:MM[:SS]]`);
  return { date: m[1], time: `${m[2] ?? '23'}:${m[3] ?? '59'}:${m[4] ?? '59'}` };
};

const writeJson = (file: string, data: unknown): void => {
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
};

const readJson = <T>(file: string, fallback: T): T =>
  fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf-8')) as T) : fallback;

const describeChange = (c: Change): string => {
  if (c.action === 'added') return `   + ${c.date} at ${c.to} (${c.reason})`;
  if (c.action === 'removed') return `   - ${c.date} (was ${c.from}; ${c.reason})`;
  return `   ~ ${c.date}: ${c.from} -> ${c.to} (${c.reason})`;
};

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const allowMassRemoval = process.argv.includes('--allow-mass-removal');
  const now = parseNow(process.argv);
  console.log(
    `🔄 Syncing golf days from rollcall_calendar.json as of ${now.date} ${now.time} ET${dryRun ? ' (DRY RUN)' : ''}\n`
  );

  if (!fs.existsSync(CALENDAR_PATH)) {
    console.error('🚨 data/rollcall_calendar.json is missing. Run `npm run fetch` to download it.');
    process.exit(1);
  }
  const rows = (JSON.parse(fs.readFileSync(CALENDAR_PATH, 'utf-8')) as CalendarRow[]).filter(Boolean);
  const current = JSON.parse(fs.readFileSync(EVENTS_PATH, 'utf-8')) as StoredEvents;
  const result = syncGolfDays(rows, current, now, TERM_START);

  const added = result.changes.filter((c) => c.action === 'added');
  const removed = result.changes.filter((c) => c.action === 'removed');
  const relabelled = result.changes.filter((c) => c.action === 'relabelled');

  console.log(`📊 Calendar rows: ${rows.length}`);
  console.log(`📊 golf-events.json: ${Object.keys(current).length} days before, ${Object.keys(result.events).length} after\n`);

  // Rows the sync and the trips count at the Virginia club, as Factbase has them.
  const filed = refileDrives(rows, now);
  const refiled = rows.filter((row, i) => filed[i] !== row);
  if (refiled.length > 0) {
    console.log(
      `↪️  FILED UNDER BEDMINSTER, COUNTED AT THE VIRGINIA CLUB (logged too close to a White House move to have been there) (${refiled.length}):`
    );
    refiled.forEach((r) => console.log(`   ${r.date} ${r.time}: ${r.details}`));
    console.log('');
  }

  for (const [title, list] of [
    ['🆕 ADDED', added],
    ['🗑️  REMOVED (calendar no longer logs a golf-venue visit)', removed],
    ['✏️  RELABELLED (calendar logs a different venue)', relabelled],
  ] as const) {
    if (list.length === 0) continue;
    console.log(`${title} (${list.length}):`);
    list.forEach((c) => console.log(describeChange(c)));
    console.log('');
  }
  if (result.changes.length === 0) console.log('✅ No added, removed or relabelled days.\n');

  if (result.mismatches.length > 0) {
    console.log(`⚠️  HAND-CURATED DAYS WHOSE LABEL DISAGREES WITH THE CALENDAR (${result.mismatches.length}):`);
    result.mismatches.forEach((m) =>
      console.log(`   ${m.date}: labelled ${m.label}, calendar logs ${m.venue} (${m.expected ?? 'unmapped'})`)
    );
    console.log(
      '   (Not changed automatically. Fix the label by hand: until then the update job stops at\n' +
        '   the data check and commits and posts nothing.)\n'
    );
  }
  if (result.uncorroborated.length > 0) {
    console.log(
      `ℹ️  Hand-curated days with no club visit in the calendar (${result.uncorroborated.length}): ${result.uncorroborated.join(', ')}\n`
    );
  }

  const plan = planSyncRun(result, { dryRun, allowMassRemoval });
  if (plan.tooManyRemovals) {
    console.error(
      `🚨 Refusing to remove ${removed.length} days in one run (limit ${MAX_REMOVALS}). ` +
        'The calendar download may be incomplete. Check it, then re-run with --allow-mass-removal.'
    );
  }

  const trips = buildTrips(
    rows,
    Object.entries(result.events).map(([date, e]) => ({ date, region: regionForLabel(e.location) })),
    now,
    TERM_START
  );

  if (plan.write) {
    writeJson(EVENTS_PATH, result.events);
    writeJson(TRIPS_PATH, trips);
    const calendarSummary: CalendarSummary = {
      latestDate: rows[0].date,
      golfDates: [...deriveGolfDays(filed, now, TERM_START).keys()].sort(),
    };
    writeJson(SUMMARY_PATH, calendarSummary);
    // Removals, relabels and late additions (utils/sync.ts changesToLog).
    const log = readJson<CorrectionEntry[]>(CORRECTIONS_PATH, []);
    const corrections = changesToLog(result.changes, log, now.date);
    if (corrections.length > 0) writeJson(CORRECTIONS_PATH, appendCorrections(log, corrections));
    console.log(`💾 Wrote golf-events.json (${Object.keys(result.events).length} days) and trips.json (${trips.length} trips)`);
  }

  if (result.skipped.length > 0) {
    console.error(`\n🚨 GOLF VENUES MISSING FROM VENUE_LABELS (${result.skipped.length}):`);
    result.skipped.forEach(({ date, venue }) => console.error(`   ${date}: "${venue}"`));
    console.error('   Add each venue to VENUE_LABELS in utils/calendar.ts, then re-run.\n');
  }

  // One machine-readable line for the auto-update commit message.
  const summary = `added=${added.length} removed=${removed.length} relabelled=${relabelled.length}`;
  console.log(`SYNC_SUMMARY ${summary}`);
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, summary.split(' ').join('\n') + '\n');
  }

  if (dryRun) console.log('📝 Run without --dry-run to write the changes.');
  if (plan.exitCode !== 0) process.exit(plan.exitCode);
}

// Only sync when run as a script. Without this guard, importing the module
// (the unit tests do) would run a real sync as a side effect of the import.
const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
const thisPath = fileURLToPath(import.meta.url);
if (invokedPath === thisPath) {
  main();
}
