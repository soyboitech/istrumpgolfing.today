// components/home/StatPopupBody.tsx
import Link from 'next/link';
import styles from '../../styles/Home.module.css';
import breakdownStyles from '../../styles/visitsBreakdown.module.css';
import type {
  CostBreakdown,
  TierCounts,
  VisitsBreakdown,
  VisitsBreakdownLocation,
} from '../../utils/statsCalculator';
import { HISTORICAL_GOLF_ROWS, MEASURE_NOTE, golfPercentage } from '../../data/presidentialStats';
import { DOLLAR_YEAR } from '../../data/costModel';
import { formatRoundedCost } from '../../utils/costDisplay';
import { TIER_INFO, type EvidenceTier } from '../../utils/evidence';

type Kind = 'days' | 'percentage' | 'cost';

interface StatPopupBodyProps {
  kind: Kind;
  costBreakdown: CostBreakdown[];
  visitsBreakdown: VisitsBreakdown;
  daysGolfed: number;
  totalCost: number;
  costLow: number;
  costHigh: number;
  percentage: string;
}

/** Counted tiers, strongest evidence first. */
const COUNTED_TIERS: EvidenceTier[] = ['reported', 'daytime', 'stay', 'short'];

const TIER_CLASS: Record<EvidenceTier, string> = {
  reported: breakdownStyles.tierReported,
  daytime: breakdownStyles.tierDaytime,
  stay: breakdownStyles.tierStay,
  short: breakdownStyles.tierShort,
  arrival: breakdownStyles.tierArrival,
  evening: breakdownStyles.tierEvening,
};

const TierBar = ({ counts }: { counts: TierCounts }) => {
  const total = COUNTED_TIERS.reduce((sum, t) => sum + counts[t], 0) || 1;
  return (
    <div className={breakdownStyles.bar} aria-hidden="true">
      {COUNTED_TIERS.map((tier) => (
        <div
          key={tier}
          className={`${breakdownStyles.tierBar} ${TIER_CLASS[tier]}`}
          style={{ flex: counts[tier] / total }}
        />
      ))}
    </div>
  );
};

const LocationRow = ({ row }: { row: VisitsBreakdownLocation }) => {
  const strong = row.byTier.reported + row.byTier.daytime;
  return (
    <div className={breakdownStyles.locRow}>
      <div className={breakdownStyles.locHeader}>
        <span className={breakdownStyles.locName}>{row.location}</span>
        <span className={breakdownStyles.locTotal}>{row.total}</span>
      </div>
      <TierBar counts={row.byTier} />
      <div className={breakdownStyles.locFooter}>
        <span>Golf reported or daytime visit logged: {strong}</span>
        <span>Other: {row.total - strong}</span>
      </div>
    </div>
  );
};

const StatPopupBody = ({
  kind,
  costBreakdown,
  visitsBreakdown,
  daysGolfed,
  totalCost,
  costLow,
  costHigh,
  percentage,
}: StatPopupBodyProps) => {
  if (kind === 'days') {
    const { total, notCounted, byTier, strong, byLocation } = visitsBreakdown;
    const headline = total > 0 ? total : daysGolfed;

    return (
      <div className={breakdownStyles.body}>
        <section className={breakdownStyles.headlineCard}>
          <div className={breakdownStyles.headlineRow}>
            <span className={breakdownStyles.headlineNumber}>{headline}</span>
            <span className={breakdownStyles.headlineLabel}>golf days</span>
          </div>
          <TierBar counts={byTier} />
          <div className={breakdownStyles.legend}>
            {COUNTED_TIERS.map((tier) => (
              <span key={tier} className={breakdownStyles.legendItem} title={TIER_INFO[tier].description}>
                <span className={`${breakdownStyles.legendSwatch} ${TIER_CLASS[tier]}`} />
                <span>
                  {TIER_INFO[tier].label}: <strong>{byTier[tier]}</strong>
                </span>
              </span>
            ))}
          </div>
          {notCounted > 0 && (
            <p className={breakdownStyles.notCounted}>
              Club visits without golf: <strong>{notCounted}</strong>. Evening events:{' '}
              <strong>{byTier.evening}</strong>. Evening arrivals at a club resort:{' '}
              <strong>{byTier.arrival}</strong>. They are tracked separately and not counted as
              golf days; with them, days at a club in all: <strong>{headline + notCounted}</strong>.{' '}
              <Link href="/about/#club-visits" className={breakdownStyles.methodologyLink}>
                See each one &rarr;
              </Link>
            </p>
          )}
          {total > 0 && (
            <p className={breakdownStyles.dateSplit}>
              <strong>{strong}</strong> of the {total} have golf reported or a logged daytime visit;
              the other {total - strong} rest on partial evidence.
            </p>
          )}
        </section>

        {byLocation.length > 0 && (
          <>
            <h3 className={breakdownStyles.sectionTitle}>By location</h3>
            <div className={breakdownStyles.locList}>
              {byLocation.map((row) => (
                <LocationRow key={row.location} row={row} />
              ))}
            </div>
          </>
        )}

        <aside className={breakdownStyles.methodology}>
          <div className={breakdownStyles.methodologyTitle}>How we count</div>
          <p className={breakdownStyles.methodologyText}>
            A day counts when the president&apos;s public schedule logs him at one of his golf clubs
            during the day, or golf is reported.{' '}
            <strong className={breakdownStyles.methodologyAccent}>Golf reported</strong>: a news
            report, photo or post, or the calendar itself, says he played.{' '}
            <strong>Daytime visit logged</strong>: the calendar logged him arriving before 3 PM
            local time and staying 2.5 hours or more. <strong>Day at a club resort</strong>: he was
            staying at the club (Bedminster, Turnberry, Aberdeen, Doonbeg) and play was not logged.{' '}
            <strong>Short or partly logged</strong>: under 2.5 hours, or an arrival or departure
            missing. Evening-only visits are tracked as club visits without golf, not counted. Trump National
            Doral, a resort that mostly hosts events, counts only when an independent source reports
            golf.{' '}
            <Link href="/about/#counting" className={breakdownStyles.methodologyLink}>
              Full methodology &rarr;
            </Link>
          </p>
        </aside>
      </div>
    );
  }

  if (kind === 'percentage') {
    // Derive every historical row from the canonical data file so the popup
    // can never disagree with the comparison page or the home callout.
    const presidents: { name: string; pct: number; live: boolean }[] = [
      { name: 'Trump (Term 2)', pct: parseFloat(percentage), live: true },
      ...HISTORICAL_GOLF_ROWS.map((row) => ({
        name: row.popupLabel,
        pct: parseFloat(golfPercentage(row, 1)),
        live: false,
      })),
    ];
    const maxPct = Math.max(...presidents.map((p) => p.pct));
    return (
      <div className={styles.popupList}>
        {presidents.map((p) => (
          <div key={p.name} className={styles.popupRow}>
            <div className={styles.popupRowHeader}>
              <span className={styles.popupRowLabel}>
                {p.name}
                {p.live && <span className={styles.popupLiveTag}> LIVE</span>}
              </span>
              <span className={styles.popupRowValue}>{p.pct}%</span>
            </div>
            <div className={styles.popupBar}>
              <div
                className={styles.popupBarFill}
                style={{ width: `${(p.pct / maxPct) * 100}%` }}
              />
            </div>
          </div>
        ))}
        <p className={styles.popupCostDetail}>
          {MEASURE_NOTE} A day at a club is not always a day of golf. The comparison page gives
          each count&apos;s source.
        </p>
        <Link href="/comparison/" className={styles.popupLink}>
          See full comparison &rarr;
        </Link>
      </div>
    );
  }

  // kind === 'cost'
  const max = Math.max(...costBreakdown.map((r) => r.cost.central), 1);
  return (
    <div className={styles.popupList}>
      {costBreakdown.map((row) => (
        <div key={row.region} className={styles.popupRow}>
          <div className={styles.popupRowHeader}>
            <span className={styles.popupRowLabel}>{row.label}</span>
            <span className={styles.popupRowValue}>
              {row.region === 'DC' ? 'not costed' : formatRoundedCost(row.cost.central)}
            </span>
          </div>
          <div className={styles.popupCostDetail}>
            {row.region === 'DC'
              ? `${row.trips} local outing${row.trips === 1 ? '' : 's'}, usually by motorcade`
              : `${row.trips} trip${row.trips === 1 ? '' : 's'}, ${row.days} days away · low ${formatRoundedCost(row.cost.low)} · high ${formatRoundedCost(row.cost.high)}`}
          </div>
          <div className={styles.popupBar}>
            <div
              className={styles.popupBarFill}
              style={{ width: `${(row.cost.central / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
      <div className={styles.popupTotal}>
        <span className={styles.popupTotalLabel}>Total (rounded)</span>
        <span className={styles.popupTotalValue}>~{formatRoundedCost(totalCost)}</span>
      </div>
      <p className={styles.popupCostDetail}>
        Range {formatRoundedCost(costLow)}&ndash;{formatRoundedCost(costHigh)}, in {DOLLAR_YEAR}{' '}
        dollars. Costs are counted per trip: round-trip flights plus each day on the ground
        (Bedminster: a flat amount per trip). Trips and days are those in the central estimate;
        the low estimate counts fewer trips and the high estimate more, so they are not ranges for
        the same trips. Figures are rounded, so the rows may not add up to the total.
      </p>
      <Link href="/cost-breakdown/#methodology" className={styles.popupLink}>
        How we calculate this &rarr;
      </Link>
      <Link href="/cost-breakdown/" className={styles.popupLink}>
        View full cost breakdown &rarr;
      </Link>
    </div>
  );
};

export default StatPopupBody;
