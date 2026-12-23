import { describe, it, expect } from 'vitest';
import {
  calculateGolfStats,
  countedGolfDays,
  getClubHours,
  getClubVisitsWithoutGolf,
  getEvidenceWindows,
  getLocationBreakdown,
  getVisitsBreakdown,
  getWeekendShare,
} from '../utils/statsCalculator';
import { deriveGolfDays, describeDay, rowsByDate } from '../utils/calendar';
import { CALENDAR_URL } from '../utils/sync';
import { GolfLocation, type Events } from '../types';
import { estimateCosts } from '../utils/costs';
import type { Trip } from '../utils/trips';
import { BEDMINSTER, DORAL, evidence, LATER, row, SCHEDULE, visit, WPB } from './helpers';

const EVENTS: Events = {
  // Saturday and Sunday at the West Palm Beach club.
  '2025-02-01': { location: GolfLocation.WEST_PALM, url: CALENDAR_URL, type: 'golf', evidence: evidence('daytime') },
  '2025-02-02': {
    location: GolfLocation.WEST_PALM,
    url: CALENDAR_URL,
    type: 'golf',
    evidence: evidence('daytime', { arrival: '11:00', hours: 4 }),
  },
  // A Wednesday dinner: listed, not counted.
  '2025-02-05': {
    location: GolfLocation.WASHINGTON_DC,
    url: CALENDAR_URL,
    type: 'golf',
    evidence: evidence('evening', { arrival: '19:00', departure: '21:00', hours: 2 }),
  },
  // Friday evening arrival at Bedminster: listed, not counted.
  '2025-02-07': {
    location: GolfLocation.BEDMINSTER,
    url: CALENDAR_URL,
    type: 'golf',
    evidence: evidence('arrival', { arrival: '18:00', departure: null, hours: null }),
  },
  // Saturday at Bedminster, golf reported in the news.
  '2025-02-08': {
    location: GolfLocation.BEDMINSTER,
    url: 'https://apnews.com/article/example',
    type: 'golf',
    evidence: evidence('stay', { arrival: null, departure: null, hours: null }),
  },
  // Not a golf event type.
  '2025-02-10': { location: GolfLocation.BEDMINSTER, url: CALENDAR_URL, type: 'arrival' },
};

describe('calculateGolfStats', () => {
  it('counts golf days by the evidence rule', () => {
    const stats = calculateGolfStats(EVENTS, []);
    expect(stats.daysGolfed).toBe(3);
    expect(stats.clubDaysNotCounted).toBe(2);
    expect(countedGolfDays(EVENTS).map(([d]) => d)).toEqual(['2025-02-01', '2025-02-02', '2025-02-08']);
  });
});

describe('getClubVisitsWithoutGolf', () => {
  const at = (location: GolfLocation, kind: 'daytime' | 'arrival' | 'evening', arrival: string) => ({
    location,
    url: CALENDAR_URL,
    type: 'golf' as const,
    evidence: evidence(kind, { arrival }),
  });
  const trip = (region: Trip['region'], start: string, end: string, days: number, golfDays: string[]): Trip => ({
    region,
    start,
    end,
    departed: start,
    returned: end,
    days,
    nights: days - 1,
    ongoing: false,
    golfDays,
    officialEvents: [],
  });
  const events: Events = {
    // A dinner at the Virginia club.
    '2025-04-24': at(GolfLocation.WASHINGTON_DC, 'evening', '19:25'),
    // Friday evening at Bedminster, golf day on Saturday: the trip is charged.
    '2025-05-23': at(GolfLocation.BEDMINSTER, 'arrival', '16:30'),
    '2025-05-24': at(GolfLocation.BEDMINSTER, 'daytime', '10:00'),
    // A reception at the Los Angeles club on a trip with no golf day.
    '2026-08-04': at(GolfLocation.LOS_ANGELES, 'evening', '20:06'),
    // An evening at the West Palm Beach club that is in no trip.
    '2026-11-10': at(GolfLocation.WEST_PALM, 'evening', '18:00'),
  };
  const trips: Trip[] = [
    trip('NJ', '2025-05-23', '2025-05-25', 3, ['2025-05-23', '2025-05-24']),
    trip('WEST', '2026-08-04', '2026-08-05', 2, ['2026-08-04']),
  ];
  const costs = estimateCosts(events, trips);
  const visits = getClubVisitsWithoutGolf(events, costs.trips);

  it('lists the club days that are not golf days, newest first', () => {
    expect(visits.visits.map((v) => v.date)).toEqual(['2026-11-10', '2026-08-04', '2025-05-23', '2025-04-24']);
    expect(visits).toMatchObject({ total: 4, eveningEvents: 3, eveningArrivals: 1 });
    expect(visits.visits[2]).toMatchObject({ kind: 'arrival', arrival: '16:30', location: GolfLocation.BEDMINSTER });
  });

  it('says how the cost estimate treats each one', () => {
    expect(Object.fromEntries(visits.visits.map((v) => [v.date, v.costing]))).toEqual({
      '2025-04-24': 'local',
      '2025-05-23': 'trip',
      '2026-08-04': 'highOnly',
      '2026-11-10': 'none',
    });
    expect(visits.costing).toEqual({ trip: 1, local: 1, highOnly: 1, none: 1 });
  });

  it('adds nothing to the golf days or to the central estimate', () => {
    const stats = calculateGolfStats(events, trips);
    expect(stats.daysGolfed).toBe(1);
    expect(stats.clubDaysNotCounted).toBe(4);
    expect(stats.daysAtClub).toBe(5);
    // Central: the Bedminster trip only. The Los Angeles trip is in the high estimate only.
    const withoutVisits = Object.fromEntries(
      Object.entries(events).filter(([date]) => date === '2025-05-24')
    ) as Events;
    expect(stats.costs.exact.central).toBeCloseTo(estimateCosts(withoutVisits, trips).exact.central);
    expect(stats.costs.exact.high).toBeGreaterThan(stats.costs.exact.central);
  });
});

describe('getLocationBreakdown', () => {
  it('groups counted days by location, most first', () => {
    expect(getLocationBreakdown(EVENTS)).toEqual([
      { location: GolfLocation.WEST_PALM, count: 2 },
      { location: GolfLocation.BEDMINSTER, count: 1 },
    ]);
  });
});

describe('getVisitsBreakdown', () => {
  it('splits every club day by evidence tier', () => {
    const b = getVisitsBreakdown(EVENTS);
    expect(b.total).toBe(3);
    expect(b.notCounted).toBe(2);
    expect(b.byTier).toEqual({ reported: 1, daytime: 2, stay: 0, short: 0, arrival: 1, evening: 1 });
    expect(b.strong).toBe(3);
    expect(b).toMatchObject({ beforeDecember2025: 3, sinceDecember2025: 0 });
  });
});

describe('getClubHours', () => {
  it('summarises logged hours on counted days', () => {
    expect(getClubHours(EVENTS)).toEqual({ visits: 2, totalHours: 9, medianHours: 4.5, medianArrival: '10:30' });
  });

  it('rounds a median arrival that falls on half a minute', () => {
    // 9:59 and 10:00: the median is 599.5 minutes, shown as 10:00, not 09:60.
    const events: Events = {
      '2025-02-01': {
        location: GolfLocation.WEST_PALM,
        url: CALENDAR_URL,
        type: 'golf',
        evidence: evidence('daytime', { arrival: '09:59' }),
      },
      '2025-02-02': {
        location: GolfLocation.WEST_PALM,
        url: CALENDAR_URL,
        type: 'golf',
        evidence: evidence('daytime', { arrival: '10:00' }),
      },
    };
    expect(getClubHours(events).medianArrival).toBe('10:00');
  });
});

describe('getWeekendShare', () => {
  it('counts weekend golf days and weekend days', () => {
    // Feb 1-9, 2025 has two weekends; three of the four days were golf days.
    expect(getWeekendShare(EVENTS, '2025-02-01', '2025-02-09')).toEqual({
      weekendGolfDays: 3,
      weekendDays: 4,
      weekendDaysGolfed: 3,
      weekends: 2,
      weekendsGolfed: 2,
    });
  });

  it('counts a weekend once, by its Saturday, including one cut by the start or today', () => {
    // From Sunday Feb 2 to Saturday Feb 15, 2025: the weekends of Feb 1, 8
    // and 15. Golf on Feb 2 (Sunday) and Feb 8 (Saturday) only.
    const share = getWeekendShare(EVENTS, '2025-02-02', '2025-02-15');
    expect(share.weekendDays).toBe(4);
    expect(share.weekends).toBe(3);
    expect(share.weekendsGolfed).toBe(2);
  });
});

describe('getEvidenceWindows', () => {
  // Days added by hand from a news link. On 2025-02-08 the calendar logs only
  // a lunch lid and a call time at the club: the sync keeps the day with what
  // the calendar logs there (describeDay), a short visit at a golf venue, but
  // the calendar alone does not make it a golf day. 2025-02-15 it does.
  const rows = [
    row('2025-02-08', '12:00:00', 'White House Press Office: Lunch lid until 2 PM', WPB),
    row('2025-02-08', '13:00:00', 'Out-of-Town Travel Pool Call Time', WPB, SCHEDULE),
    ...visit('2025-02-15', WPB),
  ];
  const news = 'https://apnews.com/article/example';
  const events: Events = {
    '2025-02-08': {
      location: GolfLocation.WEST_PALM,
      url: news,
      type: 'golf',
      evidence: describeDay(rowsByDate(rows), '2025-02-08', LATER)?.evidence,
    },
    '2025-02-15': {
      location: GolfLocation.WEST_PALM,
      url: news,
      type: 'golf',
      evidence: deriveGolfDays(rows, LATER).get('2025-02-15')?.evidence,
    },
    // At Doral on the White House schedule only; counted on the news link.
    '2025-02-19': {
      location: GolfLocation.DORAL_FL,
      url: news,
      type: 'golf',
      evidence: evidence('daytime', { venue: DORAL, pool: false, scheduleTimes: true }),
    },
    '2025-06-01': { location: GolfLocation.BEDMINSTER, url: CALENDAR_URL, type: 'golf', evidence: evidence('stay', { venue: BEDMINSTER }) },
  };

  it('counts a day without its news link only if the calendar alone makes it a golf day', () => {
    const calendarDays = new Set(deriveGolfDays(rows, LATER).keys());
    expect([...calendarDays]).toEqual(['2025-02-15']);
    expect(events['2025-02-08'].evidence).toMatchObject({ venue: WPB, kind: 'short' });
    const windows = getEvidenceWindows(events, calendarDays);
    expect(windows.early).toEqual({ counted: 3, strong: 3, calendarCounted: 1, calendarStrong: 1 });
    expect(windows.middle).toEqual({ counted: 1, strong: 0, calendarCounted: 1, calendarStrong: 0 });
    expect(windows.since).toEqual({ counted: 0, strong: 0, calendarCounted: 0, calendarStrong: 0 });
  });
});
