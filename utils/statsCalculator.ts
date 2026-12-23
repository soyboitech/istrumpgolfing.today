// utils/statsCalculator.ts
//
// Every figure the site shows is computed here from the events (one per day
// at a golf club, with the calendar's evidence) and the trips behind them.
// Which days count as golf days is decided in utils/evidence.ts; costs are
// counted per trip in utils/costs.ts.

import { Events, EventData } from '../types';
import { minutesToHhmm } from './calendar';
import { isSinceDecember2025, SOURCE_CALENDAR_URL } from './constants';
import { estimateCosts, type CostedTrip, type CostEstimate, type RegionCost } from './costs';
import {
  EVIDENCE_TIERS,
  evidenceTier,
  isCalendarUrl,
  isCountedGolfDay,
  isUncountedClubDay,
  TIER_INFO,
  type EvidenceTier,
} from './evidence';
import type { Trip } from './trips';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** The hand-added news links stop after April 2025 (one more in March 2026). */
export const HAND_LINKS_END = '2025-05-01';

export interface EvidenceWindow {
  /** Counted days. */
  counted: number;
  /** Counted days with golf reported or a logged daytime visit. */
  strong: number;
  /** Counted days the calendar alone counts, without the news links. */
  calendarCounted: number;
  /** Of those, the ones with golf or a daytime visit on the calendar. */
  calendarStrong: number;
}

export type EvidenceWindows = Record<'early' | 'middle' | 'since', EvidenceWindow>;

/**
 * Counted days, and those with golf reported or a logged daytime visit,
 * with and without the news links added by hand: before May 2025 (when most
 * days had one), from May to November 2025, and since December 1, 2025.
 * Without its link, a day counts only if the calendar alone makes it a golf
 * day: `calendarDays` are the dates deriveGolfDays (utils/calendar.ts) gives,
 * and the day's evidence must be in a counted tier. A day added by hand that
 * it does not give, at Doral or with only a lid or a planned event at the
 * club, does not count without its link.
 */
export const getEvidenceWindows = (events: Events, calendarDays: ReadonlySet<string>): EvidenceWindows => {
  const windows: EvidenceWindows = {
    early: { counted: 0, strong: 0, calendarCounted: 0, calendarStrong: 0 },
    middle: { counted: 0, strong: 0, calendarCounted: 0, calendarStrong: 0 },
    since: { counted: 0, strong: 0, calendarCounted: 0, calendarStrong: 0 },
  };
  const isStrong = (tier: EvidenceTier) => tier === 'reported' || tier === 'daytime';
  for (const [date, event] of Object.entries(events)) {
    if (!isCountedGolfDay(event)) continue;
    const bucket = isSinceDecember2025(date)
      ? windows.since
      : date < HAND_LINKS_END
        ? windows.early
        : windows.middle;
    bucket.counted += 1;
    if (isStrong(evidenceTier(event))) bucket.strong += 1;
    // The same day without its news link.
    if (!isCalendarUrl(event.url) && !calendarDays.has(date)) continue;
    const calendarTier = evidenceTier({ url: SOURCE_CALENDAR_URL, evidence: event.evidence });
    if (!TIER_INFO[calendarTier].counted) continue;
    bucket.calendarCounted += 1;
    if (isStrong(calendarTier)) bucket.calendarStrong += 1;
  }
  return windows;
};

/** Counted golf days, oldest first. */
export const countedGolfDays = (events: Events): Array<[string, EventData]> =>
  Object.entries(events)
    .filter(([, e]) => isCountedGolfDay(e))
    .sort(([a], [b]) => a.localeCompare(b));

/**
 * How the cost estimate treats a club visit without golf:
 * - 'trip':     it falls in a trip that is charged in the central estimate
 *               (whole trips are charged, days without golf included);
 * - 'local':    an evening at a club near Washington, reached by motorcade
 *               and not costed, like every outing there;
 * - 'highOnly': it is on a trip with no counted golf day, which is charged
 *               in the high estimate only;
 * - 'none':     it is in no trip the cost estimate knows.
 */
export type ClubVisitCosting = 'trip' | 'local' | 'highOnly' | 'none';

export const CLUB_VISIT_COSTINGS: readonly ClubVisitCosting[] = ['trip', 'local', 'highOnly', 'none'] as const;

/** A day at a golf club that is not a golf day (utils/evidence.ts). */
export interface ClubVisitWithoutGolf {
  date: string;
  location: string;
  /** Venue as the calendar logs it, when it does. */
  venue: string | null;
  /** 'evening': a dinner, fundraiser or reception; 'arrival': an evening arrival to spend the night. */
  kind: 'evening' | 'arrival';
  /** First logged arrival, "HH:MM" Eastern Time. */
  arrival: string | null;
  costing: ClubVisitCosting;
}

export interface ClubVisitsWithoutGolf {
  total: number;
  eveningEvents: number;
  eveningArrivals: number;
  costing: Record<ClubVisitCosting, number>;
  /** Newest first. */
  visits: ClubVisitWithoutGolf[];
}

/**
 * The days at a golf club that are not golf days: evening events and evening
 * arrivals. They are tracked beside the golf days, never added to them, and
 * each says how the cost estimate treats it. `units` are the costed trips
 * and outings of estimateCosts (utils/costs.ts).
 */
export const getClubVisitsWithoutGolf = (events: Events, units: CostedTrip[]): ClubVisitsWithoutGolf => {
  const unitOf = new Map<string, CostedTrip>();
  for (const unit of units) for (const date of unit.golfDays) unitOf.set(date, unit);
  const costingOf = (date: string): ClubVisitCosting => {
    const unit = unitOf.get(date);
    if (!unit) return 'none';
    if (unit.region === 'DC') return 'local';
    return unit.countedDays.length > 0 ? 'trip' : 'highOnly';
  };

  const visits: ClubVisitWithoutGolf[] = Object.entries(events)
    .filter(([, e]) => isUncountedClubDay(e))
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, e]) => ({
      date,
      location: e.location,
      venue: e.evidence?.venue ?? null,
      kind: evidenceTier(e) === 'arrival' ? 'arrival' : 'evening',
      arrival: e.evidence?.arrival ?? null,
      costing: costingOf(date),
    }));

  const costing = Object.fromEntries(CLUB_VISIT_COSTINGS.map((c) => [c, 0])) as Record<ClubVisitCosting, number>;
  for (const visit of visits) costing[visit.costing] += 1;

  return {
    total: visits.length,
    eveningEvents: visits.filter((v) => v.kind === 'evening').length,
    eveningArrivals: visits.filter((v) => v.kind === 'arrival').length,
    costing,
    visits,
  };
};

export interface GolfStats {
  /** Counted golf days (see utils/evidence.ts). */
  daysGolfed: number;
  /** Days at a golf club that do not count: evening events and evening arrivals. */
  clubDaysNotCounted: number;
  /** Those days one by one, with how the cost estimate treats each. */
  clubVisits: ClubVisitsWithoutGolf;
  /** Every day at a golf club: golf days plus club visits without golf. */
  daysAtClub: number;
  /** Central cost estimate, rounded for display. */
  totalCost: number;
  /** Low and high cost estimates, rounded for display. */
  costLow: number;
  costHigh: number;
  costs: CostEstimate;
}

export const calculateGolfStats = (events: Events, trips: Trip[]): GolfStats => {
  const costs = estimateCosts(events, trips);
  const daysGolfed = countedGolfDays(events).length;
  const clubVisits = getClubVisitsWithoutGolf(events, costs.trips);
  return {
    daysGolfed,
    clubDaysNotCounted: clubVisits.total,
    clubVisits,
    daysAtClub: daysGolfed + clubVisits.total,
    totalCost: costs.central,
    costLow: costs.low,
    costHigh: costs.high,
    costs,
  };
};

export interface LocationBreakdown {
  location: string;
  count: number;
}

export const getLocationBreakdown = (events: Events): LocationBreakdown[] => {
  const locationCounts: Record<string, number> = {};
  for (const [, event] of countedGolfDays(events)) {
    locationCounts[event.location] = (locationCounts[event.location] || 0) + 1;
  }
  return Object.entries(locationCounts)
    .sort(([, a], [, b]) => b - a)
    .map(([location, count]) => ({ location, count }));
};

export const getTopLocations = (events: Events): LocationBreakdown[] =>
  getLocationBreakdown(events).slice(0, 3);

/** Cost per destination (central, low and high), for tables and popups. */
export type CostBreakdown = RegionCost;

// Return a cumulative-visits series sampled at ~`points` evenly-spaced moments
// between term start and today. Drives the home-page sparkline (visit growth
// over the term).
export const getCumulativeGolfSeries = (
  events: Events,
  termStart: Date,
  today: Date,
  points = 12
): number[] => {
  const golfDates = countedGolfDays(events).map(([d]) => new Date(d).getTime());

  const startMs = termStart.getTime();
  const endMs = today.getTime();
  if (endMs <= startMs || golfDates.length === 0) return [];

  const series: number[] = [];
  for (let i = 0; i < points; i++) {
    const cutoff = startMs + ((endMs - startMs) * (i + 1)) / points;
    series.push(golfDates.filter((t) => t <= cutoff).length);
  }
  return series;
};

// Counted golf days in the last `windowDays` days: today and the
// windowDays - 1 days before it. `today` is UTC midnight of the ET date.
export const getRecentGolfCount = (events: Events, today: Date, windowDays = 30): number => {
  const cutoff = today.getTime() - (windowDays - 1) * MS_PER_DAY;
  return countedGolfDays(events).filter(([d]) => {
    const t = new Date(d).getTime();
    return t >= cutoff && t <= today.getTime();
  }).length;
};

export type TierCounts = Record<EvidenceTier, number>;

const emptyTierCounts = (): TierCounts =>
  Object.fromEntries(EVIDENCE_TIERS.map((t) => [t, 0])) as TierCounts;

export interface VisitsBreakdownLocation {
  location: string;
  /** Counted golf days. */
  total: number;
  byTier: TierCounts;
}

export interface VisitsBreakdown {
  /** Counted golf days. */
  total: number;
  /** Days at a club that do not count (evening events, evening arrivals). */
  notCounted: number;
  /** Every day at a club, counted or not, by evidence tier. */
  byTier: TierCounts;
  /** Counted days with a pool-logged daytime visit or reported golf. */
  strong: number;
  /** Counted days added by hand from an independent report (news report,
   * photo, video or post), which they link to instead of the calendar. */
  independent: number;
  /** Counted days dated before DECEMBER_2025_CUTOFF. */
  beforeDecember2025: number;
  /** Counted days on or after DECEMBER_2025_CUTOFF. */
  sinceDecember2025: number;
  byLocation: VisitsBreakdownLocation[];
}

export const getVisitsBreakdown = (events: Events): VisitsBreakdown => {
  const byLocation: Record<string, VisitsBreakdownLocation> = {};
  const byTier = emptyTierCounts();
  let total = 0;
  let notCounted = 0;
  let strong = 0;
  let independent = 0;
  let beforeDecember2025 = 0;
  let sinceDecember2025 = 0;

  for (const [date, e] of Object.entries(events)) {
    if (!isCountedGolfDay(e) && !isUncountedClubDay(e)) continue;
    const tier = evidenceTier(e);
    byTier[tier] += 1;
    if (!TIER_INFO[tier].counted) {
      notCounted += 1;
      continue;
    }
    total += 1;
    if (tier === 'reported' || tier === 'daytime') strong += 1;
    if (!isCalendarUrl(e.url)) independent += 1;
    if (isSinceDecember2025(date)) sinceDecember2025 += 1;
    else beforeDecember2025 += 1;
    const row =
      byLocation[e.location] ??
      (byLocation[e.location] = { location: e.location, total: 0, byTier: emptyTierCounts() });
    row.total += 1;
    row.byTier[tier] += 1;
  }

  return {
    total,
    notCounted,
    byTier,
    strong,
    independent,
    beforeDecember2025,
    sinceDecember2025,
    byLocation: Object.values(byLocation).sort((a, b) => b.total - a.total),
  };
};

export interface ClubHours {
  /** Counted days with both arrival and departure logged. */
  visits: number;
  totalHours: number;
  medianHours: number | null;
  /** Median first arrival, "HH:MM" Eastern Time. */
  medianArrival: string | null;
}

const median = (values: number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** Hours at the club on days with a logged arrival and departure. */
export const getClubHours = (events: Events): ClubHours => {
  const hours: number[] = [];
  const arrivals: number[] = [];
  for (const [, e] of countedGolfDays(events)) {
    const ev = e.evidence;
    if (!ev || ev.hours === null || !ev.arrival) continue;
    hours.push(ev.hours);
    const [h, m] = ev.arrival.split(':').map(Number);
    arrivals.push(h * 60 + m);
  }
  const medianArrival = median(arrivals);
  return {
    visits: hours.length,
    totalHours: Math.round(hours.reduce((s, h) => s + h, 0)),
    medianHours: median(hours),
    // Round the minutes first: a median of 9:59 and 10:00 is 599.5 minutes,
    // which is 10:00, not 09:60.
    medianArrival: medianArrival === null ? null : minutesToHhmm(medianArrival),
  };
};

export interface WeekendShare {
  /** Counted golf days on a Saturday or Sunday. */
  weekendGolfDays: number;
  /** Saturdays and Sundays from term start to today. */
  weekendDays: number;
  /** Weekend days that were golf days. */
  weekendDaysGolfed: number;
  /** Weekends (a Saturday and the Sunday after it) with at least one day in
   * the term so far; one under way today counts. */
  weekends: number;
  /** Weekends with at least one golf day. */
  weekendsGolfed: number;
}

export const getWeekendShare = (events: Events, termStart: string, today: string): WeekendShare => {
  const golf = new Set(countedGolfDays(events).map(([d]) => d));
  let weekendDays = 0;
  let weekendDaysGolfed = 0;
  // Each weekend is keyed by its Saturday.
  const weekends = new Set<string>();
  const weekendsGolfed = new Set<string>();
  const cursor = new Date(`${termStart}T00:00:00Z`);
  const end = new Date(`${today}T00:00:00Z`);
  while (cursor <= end) {
    const dow = cursor.getUTCDay();
    if (dow === 0 || dow === 6) {
      const iso = cursor.toISOString().slice(0, 10);
      const saturday = new Date(cursor);
      if (dow === 0) saturday.setUTCDate(saturday.getUTCDate() - 1);
      const weekend = saturday.toISOString().slice(0, 10);
      weekendDays += 1;
      weekends.add(weekend);
      if (golf.has(iso)) {
        weekendDaysGolfed += 1;
        weekendsGolfed.add(weekend);
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const weekendGolfDays = [...golf].filter((d) => {
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
    return dow === 0 || dow === 6;
  }).length;
  return {
    weekendGolfDays,
    weekendDays,
    weekendDaysGolfed,
    weekends: weekends.size,
    weekendsGolfed: weekendsGolfed.size,
  };
};
