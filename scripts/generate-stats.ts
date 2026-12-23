// scripts/generate-stats.ts
//
// Writes public/stats.json, the machine-readable summary used by the social
// poster, the embeds and anyone reusing the data. Golf days are counted by the
// rule in utils/evidence.ts; costs by the trip model in utils/costs.ts.
import fs from 'fs';
import path from 'path';
import { getStatusData } from '../data/status';
import { DOLLAR_YEAR, CPI_ADJUSTMENT } from '../data/costModel';
import {
  calculateGolfStats,
  countedGolfDays,
  getClubHours,
  getLocationBreakdown,
  getVisitsBreakdown,
  getWeekendShare,
} from '../utils/statsCalculator';
import { evidenceTier, isCalendarUrl, isCountedGolfDay } from '../utils/evidence';
import { daysInOfficeThrough, formatLocalISO, getEasternTimeISO } from '../utils/dateHelpers';
import { runInstant } from '../utils/runClock';

console.log('Generating stats.json...');

try {
  const { events, trips, termStart } = getStatusData();

  // Data validation - warn about potential issues
  const warnings: string[] = [];
  Object.entries(events).forEach(([date, event]) => {
    if (!event.url) warnings.push(`Missing source URL for ${date} (${event.location})`);
    if (!event.evidence) warnings.push(`Missing calendar evidence for ${date}; run the sync`);
  });
  if (warnings.length > 0) {
    console.log('\n⚠️  Data validation warnings:');
    warnings.forEach((w) => console.log(`   - ${w}`));
    console.log('');
  }

  // Days in office through today's Eastern Time date, both ends counted.
  const now = runInstant();
  const todayISO = getEasternTimeISO(now);
  const termStartISO = formatLocalISO(termStart);
  const daysSinceStart = daysInOfficeThrough(termStartISO, todayISO);

  const stats = calculateGolfStats(events, trips);
  const percentage = ((stats.daysGolfed / daysSinceStart) * 100).toFixed(1);
  const breakdown = getVisitsBreakdown(events);

  const golfDaysByLocation = Object.fromEntries(
    getLocationBreakdown(events).map(({ location, count }) => [location, count])
  );

  // 10 most recent counted golf days.
  const recentGolfDays = countedGolfDays(events)
    .reverse()
    .slice(0, 10)
    .map(([date, event]) => ({
      date,
      location: event.location,
      type: event.type,
      source: event.url,
      evidence: evidenceTier(event),
      venue: event.evidence?.venue ?? null,
      arrival: event.evidence?.arrival ?? null,
      departure: event.evidence?.departure ?? null,
    }));

  // Is today (ET) a counted golf day? For today the sync only accepts rows
  // the press pool has logged by now, so this is never driven by the
  // published schedule. Used by the social poster and SEO.tsx.
  const todayEvent = events[todayISO];
  const isGolfingToday = !!todayEvent && isCountedGolfDay(todayEvent);

  const byRegion = Object.fromEntries(
    stats.costs.byRegion.map((r) => [
      r.region,
      { label: r.label, trips: r.trips, days: r.days, golfDays: r.golfDays, cost: r.cost },
    ])
  );

  const response = {
    termStart: termStartISO,
    currentDate: todayISO,
    isGolfingToday,
    today: isGolfingToday
      ? {
          location: todayEvent.location,
          venue: todayEvent.evidence?.venue ?? null,
          arrival: todayEvent.evidence?.arrival ?? null,
          departure: todayEvent.evidence?.departure ?? null,
          /** True when the press pool logged him at the club today. False on a day at
           * a resort where he spent the night and the press office filed only a lid
           * or call time, and on a hand-added day the calendar does not log. */
          pool: todayEvent.evidence?.pool ?? false,
          /** True when the day rests on a news report, photo or post added by hand. */
          reported: !isCalendarUrl(todayEvent.url),
          /** How the calendar logs the day (types.ts VisitKind): 'stay' when he spent the night at a resort. */
          kind: todayEvent.evidence?.kind ?? null,
        }
      : null,
    daysSinceStart,
    /** Counted golf days (see About: what counts as a golf day). */
    totalGolfDays: stats.daysGolfed,
    /** Days at a club that are listed but not counted: evening events and evening arrivals. */
    clubDaysNotCounted: stats.clubDaysNotCounted,
    percentageGolfed: percentage,
    /**
     * Club visits without golf: days at a club that are not golf days (an
     * evening event, or an evening arrival to spend the night). Tracked
     * beside the golf days, never added to them. `costing` says how the cost
     * estimate treats them: in a trip charged in the central estimate, an
     * evening near Washington (not costed), on a trip charged in the high
     * estimate only, or in no costed trip.
     */
    clubVisitsWithoutGolf: {
      total: stats.clubVisits.total,
      eveningEvents: stats.clubVisits.eveningEvents,
      eveningArrivals: stats.clubVisits.eveningArrivals,
      costing: {
        inCentralEstimateTrip: stats.clubVisits.costing.trip,
        washingtonAreaNotCosted: stats.clubVisits.costing.local,
        highEstimateOnly: stats.clubVisits.costing.highOnly,
        notInACostedTrip: stats.clubVisits.costing.none,
      },
      days: stats.clubVisits.visits.map((v) => ({
        date: v.date,
        location: v.location,
        venue: v.venue,
        kind: v.kind,
        arrival: v.arrival,
      })),
    },
    /** Golf days plus club visits without golf, and their share of the days in office. */
    daysAtClub: stats.daysAtClub,
    percentageAtClub: ((stats.daysAtClub / daysSinceStart) * 100).toFixed(1),
    /** Central estimate, rounded; see costRange for the low and high estimates. */
    estimatedTotalCost: stats.totalCost,
    costRange: { low: stats.costLow, central: stats.totalCost, high: stats.costHigh },
    costDollarYear: DOLLAR_YEAR,
    costInflationNote: `Multiply by about ${CPI_ADJUSTMENT.factor.toFixed(2)} for ${CPI_ADJUSTMENT.asOf} prices (CPI-U).`,
    costByDestination: byRegion,
    /** Central cost of trips that began on or after December 1, 2025. */
    costSinceDecember2025: stats.costs.sinceDecember2025,
    costTripsWithOfficialBusiness: stats.costs.officialBusiness,
    golfDaysByLocation,
    golfDaysByEvidence: breakdown.byTier,
    clubHours: getClubHours(events),
    weekends: getWeekendShare(events, termStartISO, todayISO),
    recentGolfDays,
    metadata: {
      dataVersion: '3.0',
      lastUpdated: now.toISOString(),
      attribution: 'Is Trump Golfing Today?',
      website: 'https://istrumpgolfing.today',
      methodology: 'https://istrumpgolfing.today/about/',
    },
  };

  // Write to public/stats.json
  const publicDir = path.join(process.cwd(), 'public');
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir);
  }

  fs.writeFileSync(path.join(publicDir, 'stats.json'), JSON.stringify(response, null, 2));

  // Downloadable data: one row per day at a golf club, counted or not, with
  // its evidence; and the corrections log.
  const csvCell = (v: unknown): string => {
    const text = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = ['date', 'location', 'counted', 'evidence', 'venue', 'arrival_et', 'departure_et', 'hours', 'pool_logged', 'schedule_times', 'golf_logged', 'source'];
  const rows = Object.entries(events)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, e]) =>
      [
        date,
        e.location,
        isCountedGolfDay(e),
        evidenceTier(e),
        e.evidence?.venue,
        e.evidence?.arrival,
        e.evidence?.departure,
        e.evidence?.hours,
        e.evidence?.pool,
        e.evidence?.scheduleTimes,
        e.evidence?.golfLogged,
        e.url,
      ]
        .map(csvCell)
        .join(',')
    );
  fs.writeFileSync(path.join(publicDir, 'golf-days.csv'), [header.join(','), ...rows].join('\n') + '\n');

  const correctionsPath = path.join(process.cwd(), 'data', 'corrections.json');
  if (fs.existsSync(correctionsPath)) {
    fs.copyFileSync(correctionsPath, path.join(publicDir, 'corrections.json'));
  }

  console.log('✅ stats.json generated successfully!');
} catch (error) {
  console.error('❌ Error generating stats:', error);
  process.exit(1);
}
