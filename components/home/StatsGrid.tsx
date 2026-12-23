// components/home/StatsGrid.tsx
import styles from '../../styles/statsGrid.module.css';
import Sparkline from './Sparkline';
import type { LocationBreakdown } from '../../utils/statsCalculator';
import { HISTORICAL_GOLF_ROWS, golfPercentage, surname } from '../../data/presidentialStats';
import { formatRoundedCost } from '../../utils/costDisplay';

interface StatsGridProps {
  daysGolfed: number;
  /** Club visits without golf: evening events and evening arrivals (utils/evidence.ts). */
  clubVisitsWithoutGolf: number;
  daysSinceStart: number;
  percentage: string;
  totalCost: number;
  costLow: number;
  costHigh: number;
  locationBreakdown: LocationBreakdown[];
  cumulativeSeries: number[];
  recentGolfCount: number;
  obamaPct: string;
  /** Counted days added by hand from an independent report (VisitsBreakdown.independent). */
  independentDays: number;
  onOpenDays: () => void;
  onOpenPercentage: () => void;
  onOpenCost: () => void;
}

// Cost per counted golf day: central estimate / golf days. N/A when no golf
// days yet (page would be unusable in that state regardless).
const formatPerDay = (totalCost: number, daysGolfed: number) => {
  if (daysGolfed <= 0) return 'N/A';
  const perDay = totalCost / daysGolfed;
  if (perDay >= 1_000_000) return `$${(perDay / 1_000_000).toFixed(1)}M`;
  return `$${(perDay / 1_000).toFixed(0)}K`;
};

// US adult population (18 and over), 258.3M in the 2020 Census. This counts
// adults, not taxpayers or tax filers, so the card says "per US adult".
const US_ADULTS = 258_300_000;
const formatPerAdult = (totalCost: number) => {
  const v = totalCost / US_ADULTS;
  if (v < 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(1)}`;
};

const ORANGE_RAMP = ['#ff7a1a', '#fb923c', '#fdba74', '#fed7aa'];

// "Bush 0.8%" from the same rows as the comparison page. Obama's and Bush's
// counts are rounds of golf, not days at a club, and the card says so. It
// shows no ratio between the two measures ("2× Obama's pace"): a day at a
// club and a round of golf are not the same unit.
const OTHER_PRESIDENTS = HISTORICAL_GOLF_ROWS.filter(
  (r) => r.measure === 'rounds' && !r.popupLabel.startsWith('Obama')
)
  .map((r) => `${surname(r)} ${golfPercentage(r, 1)}%`)
  .join(' · ');

const StatsGrid = ({
  daysGolfed,
  clubVisitsWithoutGolf,
  daysSinceStart,
  percentage,
  totalCost,
  costLow,
  costHigh,
  locationBreakdown,
  cumulativeSeries,
  recentGolfCount,
  obamaPct,
  independentDays,
  onOpenDays,
  onOpenPercentage,
  onOpenCost,
}: StatsGridProps) => {
  // Top 3 locations (the chip row), with everything else folded into "Other".
  const topLocations: LocationBreakdown[] = (() => {
    if (locationBreakdown.length <= 3) return locationBreakdown;
    const top = locationBreakdown.slice(0, 2);
    const rest = locationBreakdown.slice(2);
    const other = rest.reduce((sum, l) => sum + l.count, 0);
    return [...top, { location: 'Other', count: other }];
  })();

  const totalForBar = topLocations.reduce((s, l) => s + l.count, 0) || 1;

  // Every day at a club: golf days plus the visits without golf. Shown
  // beside the headline, never in it.
  const daysAtClub = daysGolfed + clubVisitsWithoutGolf;
  const daysAtClubPct = daysSinceStart > 0 ? ((daysAtClub / daysSinceStart) * 100).toFixed(1) : '0.0';

  return (
    <div className={styles.grid}>
      {/* Primary card — golf days */}
      <button
        type="button"
        className={`${styles.card} ${styles.cardPrimary}`}
        onClick={onOpenDays}
        aria-label={
          clubVisitsWithoutGolf > 0
            ? `Golf days: ${daysGolfed} of ${daysSinceStart} days. Club visits without golf: ${clubVisitsWithoutGolf}. Days at a club: ${daysAtClub}. Tap for breakdown.`
            : `Golf days: ${daysGolfed} of ${daysSinceStart} days. Tap for breakdown.`
        }
      >
        <div className={styles.cardHeader}>
          <span className={styles.label}>Golf Days</span>
          {recentGolfCount > 0 && cumulativeSeries.length >= 2 && (
            <span className={styles.delta} aria-label={`${recentGolfCount} golf days in the last 30 days`}>
              <span>+{recentGolfCount} last 30d</span>
              <Sparkline
                values={cumulativeSeries}
                color="#22c55e"
                width={64}
                height={20}
                ariaLabel="Cumulative golf days over the term"
              />
            </span>
          )}
        </div>
        <div className={styles.bigRow}>
          <span className={styles.bigNumber}>{daysGolfed}</span>
          <span className={styles.denominator}>of {daysSinceStart} days</span>
        </div>
        {clubVisitsWithoutGolf > 0 && (
          <p className={styles.detail}>
            Club visits without golf: <strong className={styles.strongWhite}>{clubVisitsWithoutGolf}</strong>
            <br />
            <span className={styles.detailMuted}>
              Days at a club in all: {daysAtClub} ({daysAtClubPct}% of days)
            </span>
          </p>
        )}
        {topLocations.length > 0 && (
          <div className={styles.breakdown}>
            <div className={styles.stackedBar}>
              {topLocations.map((loc, i) => (
                <span
                  key={loc.location}
                  className={styles.stackedSeg}
                  style={{
                    flex: loc.count / totalForBar,
                    background: ORANGE_RAMP[i] ?? ORANGE_RAMP[ORANGE_RAMP.length - 1],
                  }}
                  title={`${loc.location}: ${loc.count}`}
                />
              ))}
            </div>
            <div className={styles.legend}>
              {topLocations.map((loc, i) => (
                <span key={loc.location} className={styles.legendItem}>
                  <span
                    className={styles.legendDot}
                    style={{ color: ORANGE_RAMP[i] ?? ORANGE_RAMP[ORANGE_RAMP.length - 1] }}
                    aria-hidden="true"
                  >
                    ●
                  </span>{' '}
                  {loc.location} {loc.count}
                </span>
              ))}
            </div>
          </div>
        )}
        {/* Days added by hand count on the report they link to; a Doral day
            counts only on one (utils/calendar.ts isGolfVenue). */}
        <div className={styles.source}>
          {independentDays > 0
            ? `Sources: Factbase calendar (press pool and White House schedule) and independent reports (${independentDays} day${independentDays === 1 ? '' : 's'})`
            : 'Source: Factbase calendar (press pool and White House schedule)'}
        </div>
      </button>

      {/* Share of term */}
      <button
        type="button"
        className={styles.card}
        onClick={onOpenPercentage}
        aria-label={`Share of term: ${percentage}%. Tap to compare with other presidents.`}
      >
        <div className={styles.cardHeader}>
          <span className={styles.label}>Share of Term</span>
        </div>
        <div className={styles.bigRow}>
          <span className={styles.bigNumber}>{percentage}%</span>
        </div>
        <p className={styles.detail}>
          <span className={styles.detailMuted}>
            Obama {obamaPct}%{OTHER_PRESIDENTS ? ` · ${OTHER_PRESIDENTS}` : ''} (rounds of golf)
          </span>
        </p>
        <div className={styles.source}>Sources: see the comparison page</div>
      </button>

      {/* Cost */}
      <button
        type="button"
        className={styles.card}
        onClick={onOpenCost}
        aria-label={`Estimated taxpayer cost: about ${formatRoundedCost(totalCost)}, range ${formatRoundedCost(costLow)} to ${formatRoundedCost(costHigh)}. Tap for breakdown.`}
      >
        <div className={styles.cardHeader}>
          <span className={styles.label}>Estimated Taxpayer Cost</span>
        </div>
        <div className={styles.bigRow}>
          <span className={`${styles.bigNumber} ${styles.bigNumberOrange}`}>
            ~{formatRoundedCost(totalCost)}
          </span>
        </div>
        <p className={styles.detail}>
          Range <strong className={styles.strongWhite}>{formatRoundedCost(costLow)}&ndash;{formatRoundedCost(costHigh)}</strong>
          <br />
          ≈ <strong className={styles.strongWhite}>{formatPerDay(totalCost, daysGolfed)}</strong> per golf
          day · ≈ <strong className={styles.strongWhite}>{formatPerAdult(totalCost)}</strong> per US adult
        </p>
        <div className={styles.source}>Source: per-trip rates from GAO-19-178 and others (2017 dollars)</div>
      </button>
    </div>
  );
};

export default StatsGrid;
