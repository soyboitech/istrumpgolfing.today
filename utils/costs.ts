// utils/costs.ts
//
// Taxpayer-cost estimate, counted per trip (see data/costModel.ts for the
// rates and their sources). Three scenarios:
//
// - central: every trip with a counted golf day, at the central formula.
// - low:     only trips with strong evidence of golf (golf reported, or a
//            logged daytime visit of 2.5 hours or more), at the lowest of the
//            destination's formulas for the trip's length.
// - high:    every trip with any day at a golf club, evening visits included,
//            at the highest of them.
//
// Whole trips are charged, including days without golf, because the flights
// and the protection detail cost the same either way. Trips that also had
// official or political business are charged in full too; their share is
// reported separately so readers can take it out. Washington-area outings
// are listed as one-day units but cost nothing: they go by motorcade (see
// data/costModel.ts).

import { REGION_RATES, type CostFormula, type RegionRates } from '../data/costModel';
import type { EventData, Events } from '../types';
import { DECEMBER_2025_CUTOFF } from './constants';
import { roundForDisplay } from './costDisplay';
import { evidenceTier, isCountedGolfDay } from './evidence';
import { regionForLabel, type Region, type Trip } from './trips';

export type Scenario = 'low' | 'central' | 'high';

export const SCENARIOS: readonly Scenario[] = ['low', 'central', 'high'] as const;

export type CostRegion = Exclude<Region, 'OTHER'>;

/** Display order of destinations. */
export const COST_REGIONS: readonly CostRegion[] = ['FL', 'NJ', 'DC', 'SCOTLAND', 'IRELAND', 'WEST'] as const;

/** One costed unit: a trip away, or a single Washington-area outing. */
export interface CostedTrip {
  region: CostRegion;
  /** The stay at the destination (see utils/trips.ts). */
  start: string;
  end: string;
  /** The round trip, from leaving Washington to getting back. */
  departed: string;
  returned: string;
  /** Calendar days of the stay; per-day costs apply to these. */
  days: number;
  golfDays: string[];
  /** Golf days that count (see utils/evidence.ts). */
  countedDays: string[];
  /** Golf days with strong evidence: golf reported or a logged daytime visit. */
  strongDays: string[];
  officialEvents: string[];
  ongoing: boolean;
  cost: Record<Scenario, number>;
}

export interface RegionCost {
  region: CostRegion;
  label: string;
  /** Trips (outings for the Washington area) with a counted golf day. */
  trips: number;
  /** Calendar days of those trips. */
  days: number;
  /** Counted golf days in those trips. */
  golfDays: number;
  cost: Record<Scenario, number>;
}

export interface CostEstimate {
  /** Rounded, for display. */
  low: number;
  central: number;
  high: number;
  /** Unrounded totals. */
  exact: Record<Scenario, number>;
  byRegion: RegionCost[];
  trips: CostedTrip[];
  /** Central cost, and number of costed trips, that start on or after DECEMBER_2025_CUTOFF. */
  sinceDecember2025: { cost: number; trips: number };
  /** Central cost, and number of costed trips, that also had official or political business. */
  officialBusiness: { cost: number; trips: number };
}

const isStrong = (event: EventData | undefined): boolean => {
  if (!event) return false;
  const tier = evidenceTier(event);
  return tier === 'reported' || tier === 'daytime';
};

const apply = (formula: CostFormula, days: number): number => formula.perTrip + formula.perDay * days;

/**
 * Cost of a trip of `days` calendar days: the central formula, and the lowest
 * and highest of all the destination's formulas (see data/costModel.ts).
 */
export const tripCost = (rates: RegionRates, days: number): Record<Scenario, number> => {
  const all = [rates.central, ...rates.alternatives].map((f) => apply(f, days));
  return { low: Math.min(...all), central: apply(rates.central, days), high: Math.max(...all) };
};

export { roundForDisplay };

const isCostRegion = (region: Region): region is CostRegion => region !== 'OTHER';

/**
 * Washington-area golf days become one-day outings; trips away come from
 * data/trips.json.
 */
export const costedTrips = (events: Events, trips: Trip[]): CostedTrip[] => {
  const units: Array<Omit<CostedTrip, 'cost'>> = [];
  const describe = (dates: string[]) => {
    const golfDays = dates.filter((d) => events[d]);
    return {
      golfDays,
      countedDays: golfDays.filter((d) => isCountedGolfDay(events[d])),
      strongDays: golfDays.filter((d) => isCountedGolfDay(events[d]) && isStrong(events[d])),
    };
  };

  for (const trip of trips) {
    if (!isCostRegion(trip.region) || trip.region === 'DC') continue;
    units.push({
      region: trip.region,
      start: trip.start,
      end: trip.end,
      departed: trip.departed,
      returned: trip.returned,
      days: trip.days,
      officialEvents: trip.officialEvents,
      ongoing: trip.ongoing,
      ...describe(trip.golfDays),
    });
  }

  for (const [date, event] of Object.entries(events)) {
    if (regionForLabel(event.location) !== 'DC') continue;
    units.push({
      region: 'DC',
      start: date,
      end: date,
      departed: date,
      returned: date,
      days: 1,
      officialEvents: [],
      ongoing: false,
      ...describe([date]),
    });
  }

  return units
    .map((unit) => {
      const range = tripCost(REGION_RATES[unit.region], unit.days);
      const cost = {
        low: unit.strongDays.length > 0 ? range.low : 0,
        central: unit.countedDays.length > 0 ? range.central : 0,
        high: unit.golfDays.length > 0 ? range.high : 0,
      };
      return { ...unit, cost };
    })
    .sort((a, b) => a.start.localeCompare(b.start));
};

export const estimateCosts = (events: Events, trips: Trip[]): CostEstimate => {
  const units = costedTrips(events, trips);
  const exact = { low: 0, central: 0, high: 0 };
  const byRegion = new Map<CostRegion, RegionCost>();
  let sinceCost = 0;
  let sinceTrips = 0;
  let officialCost = 0;
  let officialTrips = 0;

  for (const unit of units) {
    for (const s of SCENARIOS) exact[s] += unit.cost[s];
    const row =
      byRegion.get(unit.region) ??
      ({
        region: unit.region,
        label: REGION_RATES[unit.region].label,
        trips: 0,
        days: 0,
        golfDays: 0,
        cost: { low: 0, central: 0, high: 0 },
      } as RegionCost);
    for (const s of SCENARIOS) row.cost[s] += unit.cost[s];
    if (unit.countedDays.length > 0) {
      row.trips += 1;
      row.days += unit.days;
      row.golfDays += unit.countedDays.length;
    }
    if (unit.cost.central > 0) {
      if (unit.start >= DECEMBER_2025_CUTOFF) {
        sinceCost += unit.cost.central;
        sinceTrips += 1;
      }
      if (unit.officialEvents.length > 0) {
        officialCost += unit.cost.central;
        officialTrips += 1;
      }
    }
    byRegion.set(unit.region, row);
  }

  return {
    low: roundForDisplay(exact.low),
    central: roundForDisplay(exact.central),
    high: roundForDisplay(exact.high),
    exact,
    byRegion: COST_REGIONS.map((r) => byRegion.get(r)).filter((r): r is RegionCost => !!r),
    trips: units,
    sinceDecember2025: { cost: sinceCost, trips: sinceTrips },
    officialBusiness: { cost: officialCost, trips: officialTrips },
  };
};
