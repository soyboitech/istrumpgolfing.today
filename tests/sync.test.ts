import { describe, it, expect } from 'vitest';
import {
  appendCorrections,
  CALENDAR_URL,
  changesToLog,
  MAX_REMOVALS,
  planSyncRun,
  syncGolfDays,
  type Change,
  type CorrectionEntry,
  type StoredEvents,
} from '../utils/sync';
import type { EtMoment } from '../utils/calendar';
import { BEDMINSTER, DC_CLUB, DORAL, row, SCHEDULE, visit, WPB } from './helpers';

const NOW: EtMoment = { date: '2026-12-06', time: '12:00:00' };
const TERM_START = '2025-01-20';
const REPORT = 'https://example.com/news-report';

describe('syncGolfDays', () => {
  it('adds a newly logged day with its evidence and the calendar as source', () => {
    const result = syncGolfDays(visit('2026-11-29', WPB, '08:21:00', '13:40:00'), {}, NOW, TERM_START);
    expect(result.events['2026-11-29']).toEqual({
      location: 'West Palm Beach, FL',
      url: CALENDAR_URL,
      type: 'golf',
      evidence: expect.objectContaining({ venue: WPB, kind: 'daytime', arrival: '08:21', departure: '13:40' }),
    });
    expect(result.changes).toEqual([
      { date: '2026-11-29', action: 'added', to: 'West Palm Beach, FL', reason: `calendar logs ${WPB}` },
    ]);
  });

  it('relabels a calendar day when the calendar logs another club', () => {
    const current: StoredEvents = {
      '2026-07-25': { location: 'Bedminster, NJ', url: CALENDAR_URL, type: 'golf' },
    };
    const result = syncGolfDays(visit('2026-07-25', DC_CLUB), current, NOW, TERM_START);
    expect(result.events['2026-07-25'].location).toBe('Washington, DC');
    expect(result.changes).toEqual([
      {
        date: '2026-07-25',
        action: 'relabelled',
        from: 'Bedminster, NJ',
        to: 'Washington, DC',
        reason: `calendar logs ${DC_CLUB}`,
      },
    ]);
  });

  it('leaves a hand-curated label alone and reports the disagreement', () => {
    const current: StoredEvents = { '2025-02-01': { location: 'Mar-a-Lago', url: REPORT, type: 'golf' } };
    const result = syncGolfDays(visit('2025-02-01', WPB), current, NOW, TERM_START);
    expect(result.events['2025-02-01'].location).toBe('Mar-a-Lago');
    expect(result.changes).toEqual([]);
    expect(result.mismatches).toEqual([
      { date: '2025-02-01', label: 'Mar-a-Lago', venue: WPB, expected: 'West Palm Beach, FL' },
    ]);
  });

  it('removes calendar days the calendar no longer supports, saying why', () => {
    const rows = [row('2026-08-29', '10:00:00', 'TBD: The President arrives Sterling, Virginia', BEDMINSTER, SCHEDULE)];
    const current: StoredEvents = {
      '2026-08-29': { location: 'Bedminster, NJ', url: CALENDAR_URL, type: 'golf' },
      '2026-12-25': { location: 'West Palm Beach, FL', url: CALENDAR_URL, type: 'golf' },
    };
    const result = syncGolfDays(rows, current, NOW, TERM_START);
    expect(result.events).toEqual({});
    expect(result.changes.map((c) => [c.date, c.action, c.reason])).toEqual([
      ['2026-12-25', 'removed', 'date has not happened yet'],
      [
        '2026-08-29',
        'removed',
        'the calendar does not show him at a golf venue: no pool report, timed arrival or departure, or night there',
      ],
    ]);
  });

  it('skips an unmapped golf venue rather than guessing a label', () => {
    const rows = [
      row('2026-03-01', '08:30:00', 'The President departs The White House', 'The White House'),
      ...visit('2026-03-01', 'Some New Golf Club'),
    ];
    const result = syncGolfDays(rows, {}, NOW, TERM_START);
    expect(result.events).toEqual({});
    expect(result.skipped).toEqual([{ date: '2026-03-01', venue: 'Some New Golf Club' }]);
  });

  it('keeps the label of an existing day whose venue is unmapped, and reports it', () => {
    const current: StoredEvents = {
      '2026-03-01': { location: 'Washington, DC', url: CALENDAR_URL, type: 'golf' },
    };
    const result = syncGolfDays(visit('2026-03-01', 'Some New Golf Club'), current, NOW, TERM_START);
    expect(result.events['2026-03-01'].location).toBe('Washington, DC');
    expect(result.skipped).toEqual([{ date: '2026-03-01', venue: 'Some New Golf Club' }]);
  });

  it('describes hand-curated Doral days from the calendar', () => {
    const current: StoredEvents = { '2025-02-19': { location: 'Doral, FL', url: REPORT, type: 'golf' } };
    const result = syncGolfDays(visit('2025-02-19', DORAL, '09:25:00', '16:00:00'), current, NOW, TERM_START);
    expect(result.uncorroborated).toEqual([]);
    expect(result.mismatches).toEqual([]);
    expect(result.events['2025-02-19'].evidence).toMatchObject({ venue: DORAL, kind: 'daytime' });
  });

  it('lists hand-curated days with no club visit in the calendar and keeps them', () => {
    const current: StoredEvents = { '2025-01-26': { location: 'Doral, FL', url: REPORT, type: 'golf' } };
    const result = syncGolfDays([], current, NOW, TERM_START);
    expect(result.uncorroborated).toEqual(['2025-01-26']);
    expect(result.events['2025-01-26']).toMatchObject({ location: 'Doral, FL', evidence: { kind: 'unlogged' } });
  });

  it('is stable: a second run changes nothing', () => {
    const rows = [...visit('2026-11-28', WPB), ...visit('2026-11-29', DC_CLUB)];
    const first = syncGolfDays(rows, {}, NOW, TERM_START);
    const second = syncGolfDays(rows, first.events, NOW, TERM_START);
    expect(second.changes).toEqual([]);
    expect(second.events).toEqual(first.events);
  });
});

describe('planSyncRun', () => {
  const removals = (n: number): Change[] =>
    Array.from({ length: n }, (_, i) => ({
      date: `2026-01-${String(i + 1).padStart(2, '0')}`,
      action: 'removed' as const,
      from: 'Bedminster, NJ',
      reason: 'test',
    }));
  const run = { dryRun: false, allowMassRemoval: false };

  it('writes and succeeds on an ordinary run', () => {
    expect(planSyncRun({ changes: removals(MAX_REMOVALS), skipped: [] }, run)).toEqual({
      write: true,
      tooManyRemovals: false,
      exitCode: 0,
    });
  });

  it('refuses to write, and fails, when a run would remove more than MAX_REMOVALS days', () => {
    expect(planSyncRun({ changes: removals(MAX_REMOVALS + 1), skipped: [] }, run)).toEqual({
      write: false,
      tooManyRemovals: true,
      exitCode: 1,
    });
  });

  it('writes a mass removal only when the run allows it', () => {
    expect(
      planSyncRun({ changes: removals(MAX_REMOVALS + 5), skipped: [] }, { ...run, allowMassRemoval: true })
    ).toEqual({ write: true, tooManyRemovals: false, exitCode: 0 });
  });

  it('fails the run when a golf venue is not in VENUE_LABELS', () => {
    const plan = planSyncRun({ changes: [], skipped: [{ date: '2026-03-01', venue: 'Some New Golf Club' }] }, run);
    expect(plan.exitCode).toBe(1);
  });

  it('never writes on a dry run', () => {
    expect(planSyncRun({ changes: [], skipped: [] }, { ...run, dryRun: true }).write).toBe(false);
  });
});

describe('changesToLog', () => {
  const today = '2026-06-20';
  const added = (date: string): Change => ({ date, action: 'added', to: 'Bedminster, NJ', reason: 'test' });

  it('logs every removal and relabel, with the day of the run', () => {
    const changes: Change[] = [
      { date: '2026-06-19', action: 'removed', from: 'Bedminster, NJ', reason: 'test' },
      { date: '2026-06-18', action: 'relabelled', from: 'Bedminster, NJ', to: 'Washington, DC', reason: 'test' },
    ];
    expect(changesToLog(changes, [], today)).toEqual(changes.map((c) => ({ changed: today, ...c })));
  });

  it('logs a day added more than a week late, not one added on time', () => {
    const logged = changesToLog([added('2026-06-12'), added('2026-06-13'), added('2026-06-19')], [], today);
    expect(logged.map((c) => c.date)).toEqual(['2026-06-12']);
  });

  it('logs a day the log shows as removed when it comes back, however soon', () => {
    // Newest first, as the sync writes the log.
    const log: CorrectionEntry[] = [
      { changed: '2026-06-19', date: '2026-06-19', action: 'removed', from: 'Bedminster, NJ', reason: 'test' },
      { changed: '2026-06-19', date: '2026-06-18', action: 'added', to: 'Bedminster, NJ', reason: 'test' },
      { changed: '2026-06-18', date: '2026-06-18', action: 'removed', from: 'Bedminster, NJ', reason: 'test' },
    ];
    // 06-19 was last removed, so its return is logged; 06-18 is back already.
    expect(changesToLog([added('2026-06-19'), added('2026-06-18')], log, today).map((c) => c.date)).toEqual([
      '2026-06-19',
    ]);
  });
});

describe('appendCorrections', () => {
  // One sync run that makes `change` on `today`, logged as the sync does it.
  const run = (log: CorrectionEntry[], today: string, change: Change): CorrectionEntry[] =>
    appendCorrections(log, changesToLog([change], log, today));
  const day = '2026-06-18';
  const removed: Change = { date: day, action: 'removed', from: 'Washington, DC', reason: 'test' };
  const added: Change = { date: day, action: 'added', to: 'Washington, DC', reason: 'test' };
  const relabelled: Change = { date: day, action: 'relabelled', from: 'Bedminster, NJ', to: 'Washington, DC', reason: 'test' };

  it('lists the newest change first: by date of change, then by day', () => {
    const entry = (changed: string, date: string): CorrectionEntry => ({ ...removed, changed, date });
    const log = appendCorrections([entry('2026-06-19', '2026-06-01'), entry('2026-06-17', '2026-06-05')], [
      entry('2026-06-19', '2026-06-03'),
    ]);
    expect(log.map((c) => `${c.changed} ${c.date}`)).toEqual([
      '2026-06-19 2026-06-03',
      '2026-06-19 2026-06-01',
      '2026-06-17 2026-06-05',
    ]);
  });

  it('puts a run ahead of earlier changes to the same day on the same date', () => {
    const log = run(run([], '2026-06-19', removed), '2026-06-19', added);
    expect(log.map((c) => c.action)).toEqual(['added', 'removed']);
  });

  it('logs a return after a relabel and a removal on one date', () => {
    let log = run([], '2026-06-19', relabelled);
    log = run(log, '2026-06-19', removed);
    log = run(log, '2026-06-20', added);
    expect(log.map((c) => `${c.changed} ${c.action}`)).toEqual([
      '2026-06-20 added',
      '2026-06-19 removed',
      '2026-06-19 relabelled',
    ]);
  });

  it('logs every return of a day that drops out and comes back on one date', () => {
    let log: CorrectionEntry[] = [];
    for (const change of [removed, added, removed, added]) log = run(log, '2026-06-19', change);
    expect(log.map((c) => c.action)).toEqual(['added', 'removed', 'added', 'removed']);
  });
});
