import { describe, it, expect } from 'vitest';
import { GAO_FLORIDA, REGION_RATES } from '../data/costModel';
import { estimateCosts, roundForDisplay, tripCost } from '../utils/costs';
import { formatRoundedCost } from '../utils/costDisplay';
import { CALENDAR_URL } from '../utils/sync';
import { GolfLocation, type Events } from '../types';
import type { Trip } from '../utils/trips';
import { evidence } from './helpers';

describe('cost rates', () => {
  it('give every destination a basis and a source, and every trip destination a cost', () => {
    for (const [region, rates] of Object.entries(REGION_RATES)) {
      const { low, central, high } = tripCost(rates, 3);
      // Washington-area outings go by motorcade and are not costed.
      if (region === 'DC') expect(high, region).toBe(0);
      else expect(low, region).toBeGreaterThan(0);
      expect(low, region).toBeLessThanOrEqual(central);
      expect(central, region).toBeLessThanOrEqual(high);
      expect(rates.sources.length, region).toBeGreaterThan(0);
      expect(rates.basis, region).not.toBe('');
    }
  });

  it('quote in each basis the rates the formulas use', () => {
    expect(REGION_RATES.FL.basis).toContain('$1.87M');
    expect(REGION_RATES.FL.basis).toContain('$434K');
    expect(REGION_RATES.SCOTLAND.basis).toContain('12.5 hours');
    expect(REGION_RATES.NJ.basis).toContain('$85K a day');
  });

  it('keep low <= central <= high for trips of any length', () => {
    for (const rates of Object.values(REGION_RATES)) {
      for (const days of [1, 2, 3, 4, 7, 17]) {
        const { low, central, high } = tripCost(rates, days);
        expect(low).toBeLessThanOrEqual(central);
        expect(central).toBeLessThanOrEqual(high);
      }
    }
  });

  it("reproduce GAO's total for its four Florida trips with every formula", () => {
    // GAO-19-178: four trips of 14 days in all.
    const tripDays = [4, 4, 3, 3];
    expect(tripDays.reduce((a, b) => a + b, 0)).toBe(GAO_FLORIDA.days);
    const { central, alternatives } = REGION_RATES.FL;
    for (const formula of [central, ...alternatives]) {
      const total = tripDays.reduce((sum, days) => sum + formula.perTrip + formula.perDay * days, 0);
      expect(total).toBeCloseTo(GAO_FLORIDA.totalCost, 0);
    }
  });
});

describe('roundForDisplay', () => {
  it('rounds to $5M above $20M and to $1M below', () => {
    expect(roundForDisplay(137_810_000)).toBe(140_000_000);
    expect(roundForDisplay(22_400_000)).toBe(20_000_000);
    expect(roundForDisplay(12_400_000)).toBe(12_000_000);
  });
});

describe('formatRoundedCost', () => {
  it('shows totals and subtotals rounded, never to a fraction of a million', () => {
    expect(formatRoundedCost(141_660_000)).toBe('$140M');
    expect(formatRoundedCost(112_830_000)).toBe('$115M');
    expect(formatRoundedCost(16_500_000)).toBe('$17M');
    expect(formatRoundedCost(7_278_972)).toBe('$7M');
    expect(formatRoundedCost(19_600_000)).toBe('$20M');
  });

  it('does not round a small cost down to nothing', () => {
    expect(formatRoundedCost(513_239)).toBe('$1M');
    expect(formatRoundedCost(400_000)).toBe('under $1M');
    expect(formatRoundedCost(0)).toBe('$0');
  });
});

describe('estimateCosts', () => {
  const at = (location: GolfLocation, kind: Parameters<typeof evidence>[0]) => ({
    location,
    url: CALENDAR_URL,
    type: 'golf' as const,
    evidence: evidence(kind),
  });
  const trip = (region: Trip['region'], start: string, end: string, days: number, golfDays: string[], officialEvents: string[] = []): Trip => ({
    region,
    start,
    end,
    departed: start,
    returned: end,
    days,
    nights: days - 1,
    ongoing: false,
    golfDays,
    officialEvents,
  });

  const events: Events = {
    '2025-03-08': at(GolfLocation.WEST_PALM, 'daytime'), // strong evidence
    '2025-04-24': at(GolfLocation.WASHINGTON_DC, 'evening'), // not counted
    '2025-05-24': at(GolfLocation.BEDMINSTER, 'stay'), // counted, not strong
    '2025-12-28': at(GolfLocation.WEST_PALM, 'evening'), // not counted
    '2026-04-05': at(GolfLocation.WASHINGTON_DC, 'short'), // counted, not strong
    '2026-06-06': at(GolfLocation.BEDMINSTER, 'daytime'), // strong evidence
  };
  const trips: Trip[] = [
    trip('FL', '2025-03-07', '2025-03-09', 3, ['2025-03-08'], ['Delivers remarks to the press']),
    trip('NJ', '2025-05-23', '2025-05-25', 3, ['2025-05-24']),
    trip('FL', '2025-12-27', '2025-12-29', 3, ['2025-12-28']),
    trip('NJ', '2026-06-05', '2026-06-07', 3, ['2026-06-06']),
  ];
  const { FL, NJ } = REGION_RATES;
  const result = estimateCosts(events, trips);

  it('charges whole trips: strong evidence for low, counted days for central, any club day for high', () => {
    expect(result.exact.low).toBeCloseTo(tripCost(FL, 3).low + tripCost(NJ, 3).low);
    expect(result.exact.central).toBeCloseTo(tripCost(FL, 3).central + 2 * tripCost(NJ, 3).central);
    expect(result.exact.high).toBeCloseTo(2 * tripCost(FL, 3).high + 2 * tripCost(NJ, 3).high);
    expect(result.central).toBe(roundForDisplay(result.exact.central));
  });

  it('lists each Washington-area day as one outing, at no cost', () => {
    const dc = result.byRegion.find((r) => r.region === 'DC');
    expect(dc).toMatchObject({ trips: 1, days: 1, golfDays: 1, cost: { low: 0, central: 0, high: 0 } });
  });

  it('reports the share since December 2025 and the share of trips with other business', () => {
    expect(result.sinceDecember2025.trips).toBe(1);
    expect(result.sinceDecember2025.cost).toBeCloseTo(tripCost(NJ, 3).central);
    expect(result.officialBusiness.trips).toBe(1);
    expect(result.officialBusiness.cost).toBeCloseTo(tripCost(FL, 3).central);
  });
});
