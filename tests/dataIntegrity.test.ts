// Checks on the committed data files. The label-vs-venue check is the one the
// December 2026 review asked for: it would have caught every mislabelled day.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import eventsJson from '../data/golf-events.json';
import correctionsJson from '../data/corrections.json';
import tripsJson from '../data/trips.json';
import calendarSummary from '../data/calendar-summary.json';
import { REGION_RATES } from '../data/costModel';
import {
  HISTORICAL_GOLF_ROWS,
  MEASURE_NOTE,
  OBAMA_GOLF_PCT,
  PREDECESSOR_COST_FIGURES,
  VACATION_ROWS,
  daysAwayPerYear,
  golfRowFor,
} from '../data/presidentialStats';
import { GolfLocation } from '../types';
import {
  refileDrives,
  resolveLocation,
  rowsByDate,
  toEtMoment,
  wasPresent,
  type CalendarRow,
} from '../utils/calendar';
import { isCalendarUrl } from '../utils/evidence';
import { runInstant } from '../utils/runClock';
import type { CorrectionEntry, StoredEvent } from '../utils/sync';
import { regionForLabel, type Trip } from '../utils/trips';

const events = eventsJson as Record<string, StoredEvent>;
const trips = tripsJson as Trip[];
const corrections = correctionsJson as CorrectionEntry[];
// As the sync reads the calendar: a move filed under Bedminster that the
// press pool logged too soon after he left the White House, or too soon
// before he got back, to have been there counts at the Virginia club
// (refileDrives). The calendar is not committed (.gitignore), so the check that
// reads it runs where it has been downloaded: always in the update job, which
// runs these checks before it commits, and after `npm run fetch` elsewhere.
const calendarPath = path.join(process.cwd(), 'data', 'rollcall_calendar.json');
const hasCalendar = fs.existsSync(calendarPath);
const calendar = hasCalendar
  ? (JSON.parse(fs.readFileSync(calendarPath, 'utf-8')) as CalendarRow[]).filter(Boolean)
  : [];
const rowsOn = rowsByDate(refileDrives(calendar, toEtMoment(runInstant())));

describe('golf-events.json', () => {
  it('uses only known labels, each with a costed destination', () => {
    const labels = Object.values(GolfLocation) as string[];
    for (const [date, event] of Object.entries(events)) {
      expect(labels, date).toContain(event.location);
      const region = regionForLabel(event.location);
      expect(region, date).not.toBe('OTHER');
      expect(REGION_RATES[region as keyof typeof REGION_RATES], date).toBeDefined();
    }
  });

  it('labels every day from the club the calendar logs that day', () => {
    const mismatches = Object.entries(events)
      .filter(([, e]) => e.evidence?.venue)
      .filter(([, e]) => resolveLocation(e.evidence!.venue as string) !== e.location)
      .map(([date, e]) => `${date}: labelled ${e.location}, calendar logs ${e.evidence!.venue}`);
    expect(mismatches).toEqual([]);
  });

  it.skipIf(!hasCalendar)('shows him at the club on every calendar-sourced day, not just a lid or a planned event', () => {
    // A pool report about him there, a timed arrival or departure, or a night
    // at the club resort (utils/calendar.ts wasPresent).
    const later = { date: '2030-01-01', time: '00:00:00' };
    for (const [date, event] of Object.entries(events)) {
      if (!isCalendarUrl(event.url)) continue;
      const venue = event.evidence?.venue;
      expect(venue, date).toBeTruthy();
      expect(wasPresent(rowsOn, venue as string, date, later), date).toBe(true);
    }
  });

  it('stores the calendar evidence for every day', () => {
    for (const [date, event] of Object.entries(events)) {
      expect(event.evidence, date).toBeDefined();
    }
  });
});

describe('calendar-summary.json', () => {
  it('has every calendar-sourced day, in order, none after the calendar ends', () => {
    const { golfDates, latestDate } = calendarSummary;
    expect(golfDates).toEqual([...new Set(golfDates)].sort());
    for (const date of [...golfDates, latestDate]) expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(golfDates[golfDates.length - 1] <= latestDate).toBe(true);
    const days = new Set(golfDates);
    const missing = Object.entries(events)
      .filter(([date, e]) => isCalendarUrl(e.url) && !days.has(date))
      .map(([date]) => date);
    expect(missing).toEqual([]);
  });
});

describe('corrections.json', () => {
  it('lists the newest change first, each with a reason', () => {
    const order = corrections.map((c) => `${c.changed} ${c.date}`);
    expect(order).toEqual([...order].sort().reverse());
    for (const c of corrections) expect(c.reason, `${c.changed} ${c.date}`).toBeTruthy();
  });

  it('leaves each day it logs as golf-events.json has it now', () => {
    // A day last logged as removed is gone; one last added or relabelled has
    // the label it was given. A hand edit to a logged day must be logged too.
    const latest = new Map<string, CorrectionEntry>();
    for (const c of corrections) if (!latest.has(c.date)) latest.set(c.date, c);
    for (const [date, c] of latest) {
      if (c.action === 'removed') expect(events[date], date).toBeUndefined();
      else expect(events[date]?.location, date).toBe(c.to);
    }
  });

  it('starts each change to a day where the change before it left the day', () => {
    // Oldest first: a relabel or removal starts from the label the previous
    // entry gave the day, and a day is added again only after a removal.
    const byDay = new Map<string, CorrectionEntry[]>();
    for (const c of [...corrections].reverse()) byDay.set(c.date, [...(byDay.get(c.date) ?? []), c]);
    for (const [date, changes] of byDay) {
      for (let i = 1; i < changes.length; i += 1) {
        const before = changes[i - 1];
        const left = before.action === 'removed' ? undefined : before.to;
        const label = `${date}, changed ${changes[i].changed}`;
        if (changes[i].action === 'added') expect(left, label).toBeUndefined();
        else expect(changes[i].from, label).toBe(left);
      }
    }
  });
});

describe('trips.json', () => {
  it('holds every day away from Washington in exactly one trip that spans it', () => {
    const away = Object.entries(events)
      .filter(([, e]) => !['DC', 'OTHER'].includes(regionForLabel(e.location)))
      .map(([date]) => date)
      .sort();
    expect(trips.flatMap((t) => t.golfDays).sort()).toEqual(away);
    for (const trip of trips) {
      expect(trip.days).toBe(trip.nights + 1);
      for (const date of trip.golfDays) {
        expect(date >= trip.start && date <= trip.end, `${date} in ${trip.start}..${trip.end}`).toBe(true);
        expect(regionForLabel(events[date].location)).toBe(trip.region);
      }
    }
  });
});

describe('presidentialStats.ts', () => {
  const allSources = [
    ...HISTORICAL_GOLF_ROWS.map((r) => r.source),
    ...VACATION_ROWS.flatMap((r) => r.sources),
    ...PREDECESSOR_COST_FIGURES.map((f) => f.source),
  ];

  it('links a source for every row', () => {
    for (const source of allSources) {
      expect(source.label.length, source.url).toBeGreaterThan(0);
      expect(source.url).toMatch(/^https:\/\//);
    }
    for (const row of VACATION_ROWS) expect(row.sources.length, row.president).toBeGreaterThan(0);
  });

  it('counts days at a club only for Trump, so the measure notes stay true', () => {
    for (const row of HISTORICAL_GOLF_ROWS) {
      if (row.measure === 'days') expect(row.popupLabel, row.president).toMatch(/^Trump/);
    }
    expect(MEASURE_NOTE).toBe('Trump: days at his golf clubs. Obama and Bush: rounds of golf.');
  });

  it('keeps the rows the pages quote by name', () => {
    expect(golfRowFor('Trump').count).toBe(293);
    expect(golfRowFor('Obama').measure).toBe('rounds');
    expect(golfRowFor('Bush').measure).toBe('rounds');
    expect(() => golfRowFor('Clinton')).toThrow();
    expect(OBAMA_GOLF_PCT).toBe('11.4');
  });

  it('uses full-term day counts (1,461 per term)', () => {
    for (const row of HISTORICAL_GOLF_ROWS) expect([1461, 2922]).toContain(row.daysInOffice);
  });

  it('derives days away per year from the totals', () => {
    const bush = VACATION_ROWS.find((r) => r.president === 'George W. Bush')!;
    expect(daysAwayPerYear(bush)).toBe(128);
    expect(VACATION_ROWS.map((r) => r.president)).not.toContain('Donald Trump');
  });
});
