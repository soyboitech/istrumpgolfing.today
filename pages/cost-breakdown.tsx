/* pages/cost-breakdown.tsx */
import { GetStaticProps } from 'next';
import Link from 'next/link';
import Navbar from '../components/Navbar';
import LiveTrackerBar from '../components/LiveTrackerBar';
import SEO from '../components/SEO';
import Footer from '../components/Footer';
import JsonLd from '../components/JsonLd';
import layout from '../styles/layout.module.css';
import styles from '../styles/content-page.module.css';
import { getStatusData } from '../data/status';
import { calculateGolfStats, type ClubVisitCosting } from '../utils/statsCalculator';
import { COST_REGIONS, type CostedTrip, type RegionCost, type Scenario } from '../utils/costs';
import {
  CPI_ADJUSTMENT,
  DOLLAR_YEAR,
  GAO_19_178,
  GAO_FLORIDA,
  LOUDOUN_SHERIFF,
  REGION_RATES,
  type CostFormula,
  type Source,
} from '../data/costModel';
import {
  EXTERNAL_ESTIMATES,
  GAO_FLORIDA_ITEMS,
  LEFT_OUT_SOURCES,
  TRUMP_PROPERTY_PAYMENTS,
} from '../data/costBreakdownData';
import { DECEMBER_2025_CUTOFF } from '../utils/constants';
import { formatRoundedCost } from '../utils/costDisplay';
import { runInstant } from '../utils/runClock';

interface CostBreakdownProps {
  /** Rounded for display. */
  low: number;
  central: number;
  high: number;
  exact: Record<Scenario, number>;
  byRegion: RegionCost[];
  /** Trips away with any day at a golf club, in date order. */
  trips: CostedTrip[];
  /** Washington-area outings with a counted golf day (listed, not costed). */
  outings: number;
  countedGolfDays: number;
  /** Club visits without golf, by how the estimate treats them, and their total. */
  clubVisits: { total: number; costing: Record<ClubVisitCosting, number> };
  sinceDecember2025: { cost: number; trips: number };
  officialBusiness: { cost: number; trips: number };
  buildDate: string;
}

export const getStaticProps: GetStaticProps<CostBreakdownProps> = async () => {
  const { events, trips } = getStatusData();
  const { costs, daysGolfed, clubVisits } = calculateGolfStats(events, trips);
  const dc = costs.byRegion.find((r) => r.region === 'DC');

  return {
    props: {
      low: costs.low,
      central: costs.central,
      high: costs.high,
      exact: costs.exact,
      byRegion: costs.byRegion,
      trips: costs.trips.filter((t) => t.region !== 'DC' && t.cost.high > 0),
      outings: dc?.trips ?? 0,
      countedGolfDays: daysGolfed,
      clubVisits: { total: clubVisits.total, costing: clubVisits.costing },
      sinceDecember2025: costs.sinceDecember2025,
      officialBusiness: costs.officialBusiness,
      buildDate: runInstant().toISOString(),
    },
  };
};

/**
 * Rates, GAO's figures and single trips, unrounded so the arithmetic can be
 * checked: $3.39M, $16.5M, $969K, $0. Totals and subtotals use
 * formatRoundedCost.
 */
const money = (amount: number): string => {
  if (amount === 0) return '$0';
  if (amount >= 1_000_000) {
    const m = amount / 1_000_000;
    return `$${m >= 10 ? m.toFixed(1) : m.toFixed(2)}M`;
  }
  return `$${Math.round(amount / 1000).toLocaleString('en-US')}K`;
};

const percent = (part: number, whole: number): string =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : '0%';

const formula = ({ perTrip, perDay }: CostFormula): string => {
  if (perTrip > 0 && perDay > 0) return `${money(perTrip)} per trip + ${money(perDay)} per day`;
  if (perDay > 0) return `${money(perDay)} per day`;
  return `${money(perTrip)} per trip`;
};

const day = (iso: string, withYear = true): string =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });

/** "Jan 24–27, 2025", "Jan 31 – Feb 2, 2025", "Dec 19, 2025 – Jan 4, 2026". */
const dateRange = (start: string, end: string): string => {
  if (start === end) return day(start);
  if (start.slice(0, 4) !== end.slice(0, 4)) return `${day(start)} – ${day(end)}`;
  if (start.slice(0, 7) === end.slice(0, 7)) {
    return `${day(start, false)}–${Number(end.slice(8, 10))}, ${end.slice(0, 4)}`;
  }
  return `${day(start, false)} – ${day(end)}`;
};

const SourceLinks = ({ sources }: { sources: Source[] }) => (
  <>
    {sources.map((source, i) => (
      <span key={source.url}>
        {i > 0 && '; '}
        <a href={source.url} target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
          {source.label}
        </a>
      </span>
    ))}
  </>
);

const CostBreakdown: React.FC<CostBreakdownProps> = ({
  low,
  central,
  high,
  exact,
  byRegion,
  trips,
  outings,
  countedGolfDays,
  clubVisits,
  sinceDecember2025,
  officialBusiness,
  buildDate,
}) => {
  const away = byRegion.filter((r) => r.region !== 'DC');
  const tripsAway = away.reduce((n, r) => n + r.trips, 0);
  const inflated = CPI_ADJUSTMENT.factor > 1 ? CPI_ADJUSTMENT : null;
  const totals = away.reduce(
    (t, r) => ({ days: t.days + r.days, golfDays: t.golfDays + r.golfDays }),
    { days: 0, golfDays: 0 }
  );

  const schemas = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: 'What Trump’s golf trips cost taxpayers',
      description: `Estimated taxpayer cost of the trips behind Trump’s golf days this term: about ${formatRoundedCost(central)} (range ${formatRoundedCost(low)}–${formatRoundedCost(high)}, in ${DOLLAR_YEAR} dollars), costed per trip from GAO’s accounting of 2017 Mar-a-Lago trips.`,
      author: {
        '@type': 'Organization',
        name: 'Is Trump Golfing Today?',
        url: 'https://istrumpgolfing.today',
      },
      publisher: {
        '@type': 'Organization',
        name: 'Is Trump Golfing Today?',
        url: 'https://istrumpgolfing.today',
        logo: {
          '@type': 'ImageObject',
          url: 'https://istrumpgolfing.today/files/fav/favicon-512.png',
        },
      },
      articleBody: `About ${formatRoundedCost(central)} (range ${formatRoundedCost(low)}–${formatRoundedCost(high)}, ${DOLLAR_YEAR} dollars) for the ${tripsAway} trips away from Washington behind ${totals.golfDays} of Trump’s ${countedGolfDays} golf days this term. His ${outings} outings to his club near Washington, usually by motorcade, are not costed.`,
      datePublished: '2025-01-20',
      dateModified: buildDate,
      mainEntityOfPage: 'https://istrumpgolfing.today/cost-breakdown/',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://istrumpgolfing.today' },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Cost Breakdown',
          item: 'https://istrumpgolfing.today/cost-breakdown/',
        },
      ],
    },
  ];

  return (
    <div className={layout.container}>
      <SEO
        title="Trump Golf Cost to Taxpayers - Estimate, Method and Sources"
        description={`What Trump's golf trips cost taxpayers: about ${formatRoundedCost(central)} (range ${formatRoundedCost(low)}–${formatRoundedCost(high)}, ${DOLLAR_YEAR} dollars), costed per trip from GAO's accounting, with every rate's source and every trip listed.`}
        path="/cost-breakdown/"
      />

      <JsonLd schemas={schemas} />

      <LiveTrackerBar />
      <Navbar />

      <main className={layout.main}>
        <h1 className={layout.pageTitle}>Trump Golf Cost to Taxpayers</h1>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>
            About {formatRoundedCost(central)}, between {formatRoundedCost(low)} and {formatRoundedCost(high)}
          </h2>
          <p className={styles.textBlock}>
            That is our estimate, in {DOLLAR_YEAR} dollars, of what the government has spent on the{' '}
            <strong>{tripsAway} trips away from Washington</strong> behind {totals.golfDays} of
            Trump&apos;s {countedGolfDays} golf days this term. It covers the flights, the Coast Guard patrols and
            the travel costs of the people who protect and move the president: the costs GAO counted
            when it audited four 2017 trips to Mar-a-Lago. His {outings} outings to his club near
            Washington are not in it: he usually goes by motorcade, which adds none of those costs.
            It is an estimate: no agency publishes what these trips cost.
          </p>
          {inflated && (
            <p className={styles.textBlock}>
              Prices have risen since {DOLLAR_YEAR}. At {inflated.asOf} prices the central estimate
              is about <strong>{formatRoundedCost(exact.central * inflated.factor)}</strong> (consumer prices up{' '}
              {Math.round((inflated.factor - 1) * 100)}%,{' '}
              <a href={inflated.source.url} target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
                {inflated.source.label}
              </a>
              ). Consumer prices are only a rough guide here: the cost of flying military aircraft
              has not moved with them.
            </p>
          )}
        </section>

        <section id="methodology" className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>How we estimate it</h2>
          <p className={styles.textBlock}>
            <strong>We cost trips, not golf days.</strong> Air Force One flies the same route, and the
            protection detail works the same hours, whether or not he plays on a given day. So each
            trip is charged once for the round trip and once for every day of the stay, travel days
            included, except at Bedminster, whose central rate is a flat amount per trip. Outings to
            his club near Washington are listed but not charged (see the rates below).
          </p>
          <p className={styles.textBlock}>
            <strong>The rates start from GAO.</strong> The only official accounting of these costs is{' '}
            <a href={GAO_19_178.url} target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
              {GAO_19_178.label}
            </a>
            . It found that the Defense and Homeland Security departments and other agencies spent{' '}
            {money(GAO_FLORIDA.totalCost)} on {GAO_FLORIDA.trips} trips to Mar-a-Lago in February
            and March 2017, {GAO_FLORIDA.days} days in all: {money(GAO_FLORIDA.totalCost / GAO_FLORIDA.trips)}{' '}
            per trip on average. The rates for each destination, and where they come from, are listed
            below. For destinations GAO did not audit, its figures are scaled by the flying time the
            press pool logged, except for Bedminster&apos;s central rate, which is HuffPost&apos;s
            estimate per trip.
          </p>
          {GAO_FLORIDA_ITEMS.length > 0 && (
            <div className={styles.tableContainer}>
              <table className={styles.dataTable}>
                <caption className={styles.tableCaption}>GAO-19-178: four Mar-a-Lago trips, 2017</caption>
                <tbody>
                  {GAO_FLORIDA_ITEMS.map((item) => (
                    <tr key={item.label}>
                      <td>{item.label}</td>
                      <td className={styles.numberCell}>{money(item.amount)}</td>
                    </tr>
                  ))}
                  <tr className={styles.tableTotalRow}>
                    <td>Total</td>
                    <td className={styles.numberCell}>{money(GAO_FLORIDA.totalCost)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          <p className={styles.textBlock}>
            <strong>A range, not a point.</strong> The evidence for a day, and the right way to scale
            GAO&apos;s figures, both leave room for judgment, so we give three totals:
          </p>
          <ul className={styles.contentList}>
            <li>
              <strong>Low ({formatRoundedCost(low)}):</strong> only trips with golf reported, or a logged club
              visit of 2.5 hours or more in the daytime, each at the cheapest of its destination&apos;s
              rates for a trip of that length.
            </li>
            <li>
              <strong>Central ({formatRoundedCost(central)}):</strong> every trip with a counted golf day, at
              the central rate.
            </li>
            <li>
              <strong>High ({formatRoundedCost(high)}):</strong> every trip with any day at a golf club,
              evening events included, at the most expensive rate.
            </li>
          </ul>
          {clubVisits.total > 0 && (
            <p className={styles.textBlock}>
              <strong>Club visits without golf.</strong> On {clubVisits.total} days he was at a golf
              club without it being a golf day: an evening event, or an evening arrival to spend the
              night. A visit costs the same whether or not he plays, and the estimate treats these
              days like any other day at a club. {clubVisits.costing.trip}{' '}
              {clubVisits.costing.trip === 1 ? 'is' : 'are'} in trips charged in the central
              estimate, which counts every day of a trip. {clubVisits.costing.local}{' '}
              {clubVisits.costing.local === 1 ? 'was an evening' : 'were evenings'} at his club near
              Washington, which is not costed (see below).
              {clubVisits.costing.highOnly > 0 &&
                ` ${clubVisits.costing.highOnly} ${clubVisits.costing.highOnly === 1 ? 'was' : 'were'} on a trip with no golf day, which is charged in the high estimate only.`}
              {clubVisits.costing.none > 0 &&
                ` ${clubVisits.costing.none} ${clubVisits.costing.none === 1 ? 'is' : 'are'} in no trip the estimate counts.`}{' '}
              <Link href="/about/#club-visits" className={styles.orangeLink}>
                The list is on the About page
              </Link>
              .
            </p>
          )}
          <p className={`${styles.textBlock} ${styles.noteText}`}>
            Totals and subtotals are rounded to the nearest $5 million ($1 million below $20
            million), so they may not add up exactly; the model is not accurate to the dollar. The
            cost of each trip is shown unrounded so the arithmetic can be checked. All figures
            are in {DOLLAR_YEAR} dollars, the year GAO measured, and leave out salaries and classified
            costs, as GAO did. Trips are rebuilt from the arrivals logged in the{' '}
            <a href="https://rollcall.com/factbase/trump/topic/calendar/" target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
              Factbase presidential calendar
            </a>
            , by the press pool or, once the day is over, on the White House schedule; the trip
            list below shows each one.
          </p>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Cost by destination</h2>
          <div className={styles.tableContainer}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Destination</th>
                  <th>Trips</th>
                  <th>Days there</th>
                  <th>Golf days</th>
                  <th>Low</th>
                  <th>Central</th>
                  <th>High</th>
                </tr>
              </thead>
              <tbody>
                {byRegion.map((row) =>
                  row.region === 'DC' ? (
                    <tr key={row.region}>
                      <td>{row.label}</td>
                      <td>
                        {row.trips}
                        <span className={styles.cellNote}> outings</span>
                      </td>
                      <td>{row.days}</td>
                      <td>{row.golfDays}</td>
                      <td colSpan={3} className={styles.cellNote}>
                        not costed (usually by motorcade)
                      </td>
                    </tr>
                  ) : (
                    <tr key={row.region}>
                      <td>{row.label}</td>
                      <td>{row.trips}</td>
                      <td>{row.days}</td>
                      <td>{row.golfDays}</td>
                      <td className={styles.numberCell}>{formatRoundedCost(row.cost.low)}</td>
                      <td className={styles.numberCell}>
                        <strong>{formatRoundedCost(row.cost.central)}</strong>
                      </td>
                      <td className={styles.numberCell}>{formatRoundedCost(row.cost.high)}</td>
                    </tr>
                  )
                )}
                <tr className={styles.tableTotalRow}>
                  <td>Total, trips away</td>
                  <td>{tripsAway}</td>
                  <td>{totals.days}</td>
                  <td>{totals.golfDays}</td>
                  <td className={styles.numberCell}>{formatRoundedCost(low)}</td>
                  <td className={styles.numberCell}>{formatRoundedCost(central)}</td>
                  <td className={styles.numberCell}>{formatRoundedCost(high)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className={`${styles.textBlock} ${styles.noteText}`}>
            Trips, days and golf days are those in the central estimate. The low and high columns
            count different trips (see above), so they are not ranges for the same trips. A trip
            with no counted golf day, such as the one to Los Angeles, appears only in the high
            column. Costs are rounded, so the rows may not add up to the total.
          </p>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Rates and sources</h2>
          <p className={styles.textBlock}>
            A trip costs a fixed amount for the round trip plus an amount for each day of the stay
            (Bedminster&apos;s central rate has no daily part). The central rate is our best reading of the sources; the other rates are other defensible
            ways to scale the same evidence and set the low and high estimates.
          </p>
          <div className={styles.tableContainer}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Destination</th>
                  <th>Central rate</th>
                  <th>3-day trip</th>
                  <th>How it was set</th>
                </tr>
              </thead>
              <tbody>
                {COST_REGIONS.map((region) => {
                  const rates = REGION_RATES[region];
                  const all = [rates.central, ...rates.alternatives].map((f) => f.perTrip + f.perDay * 3);
                  const mid = rates.central.perTrip + rates.central.perDay * 3;
                  if (mid === 0) {
                    return (
                      <tr key={region}>
                        <td>{rates.label}</td>
                        <td>not costed</td>
                        <td className={styles.numberCell}>–</td>
                        <td className={styles.cellNote}>
                          {rates.basis} <SourceLinks sources={rates.sources} />
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={region}>
                      <td>{rates.label}</td>
                      <td>{formula(rates.central)}</td>
                      <td className={styles.numberCell}>
                        {money(mid)}
                        {all.length > 1 && (
                          <span className={styles.cellNote}>
                            {' '}
                            ({money(Math.min(...all))}–{money(Math.max(...all))})
                          </span>
                        )}
                      </td>
                      <td className={styles.cellNote}>
                        {rates.basis} <SourceLinks sources={rates.sources} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>The trips</h2>
          <p className={styles.textBlock}>
            Every trip away with a day at a golf club, with the central cost and any official or
            political business logged on the way or while he was there. The {outings} outings near
            Washington are in the{' '}
            <Link href="/" className={styles.orangeLink}>
              calendar
            </Link>
            .
          </p>
          <div className={styles.tableContainer}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Dates</th>
                  <th>Destination</th>
                  <th>Days there</th>
                  <th>Golf days</th>
                  <th>Central cost</th>
                  <th>Other business</th>
                </tr>
              </thead>
              <tbody>
                {trips.map((trip) => {
                  const notCounted = trip.golfDays.length - trip.countedDays.length;
                  return (
                    <tr key={`${trip.region}-${trip.start}`}>
                      <td>
                        {dateRange(trip.start, trip.end)}
                        {trip.ongoing && <span className={styles.liveBadge}>under way</span>}
                        {trip.departed < trip.start && (
                          <div className={styles.cellNote}>left Washington {day(trip.departed, false)}</div>
                        )}
                        {trip.returned > trip.end && (
                          <div className={styles.cellNote}>back in Washington {day(trip.returned, false)}</div>
                        )}
                      </td>
                      <td>{REGION_RATES[trip.region].label}</td>
                      <td>{trip.days}</td>
                      <td>
                        {trip.countedDays.length}
                        {notCounted > 0 && (
                          <span className={styles.cellNote}> (+{notCounted} not counted)</span>
                        )}
                      </td>
                      <td className={styles.numberCell}>
                        {trip.cost.central > 0 ? money(trip.cost.central) : <span className={styles.cellNote}>high only</span>}
                      </td>
                      <td className={styles.cellNote}>{trip.officialEvents.join('; ')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={`${styles.textBlock} ${styles.noteText}`}>
            Days there run from the day he left Washington (or arrived from elsewhere) to the day he
            left. Golf days not counted are evening events and evening arrivals at a club; a trip with
            only those is in the high estimate only.
          </p>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Which share is golf?</h2>
          <p className={styles.textBlock}>
            <strong>
              {officialBusiness.trips} of the {tripsAway} trips
            </strong>{' '}
            in the central estimate also had official or political business outside Washington:
            meetings with foreign leaders, speeches, rallies, fundraisers. They account for{' '}
            <strong>{percent(officialBusiness.cost, exact.central)}</strong> of it. We charge them in
            full, since the golf club set the destination, but some of their cost would have been
            spent anyway. Without them the central estimate would be about{' '}
            {formatRoundedCost(exact.central - officialBusiness.cost)}.
          </p>
          <p className={styles.textBlock}>
            Trips that began on or after {day(DECEMBER_2025_CUTOFF)} account for about{' '}
            {formatRoundedCost(sinceDecember2025.cost)} ({percent(sinceDecember2025.cost, exact.central)}) of the
            central estimate, {sinceDecember2025.trips} trips. Earlier versions of the site
            marked these days as unverified; the{' '}
            <Link href="/about/" className={styles.orangeLink}>
              About page
            </Link>{' '}
            explains why it no longer does.
          </p>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>What the estimate leaves out</h2>
          <ul className={styles.contentList}>
            <li>
              Salaries of the military and civilian staff who travel, which are paid wherever the
              president is, and classified costs. GAO left both out too.
            </li>
            <li>
              The {outings} golf outings near Washington, which usually go by motorcade (the few
              helicopter flights the calendar logs are not costed either), and the local police who
              help with them: the Loudoun County sheriff&apos;s office says it is not
              reimbursed (
              <a href={LOUDOUN_SHERIFF.url} target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
                {LOUDOUN_SHERIFF.label}
              </a>
              ).
            </li>
            <li>
              Costs paid by local governments and other countries: the Palm Beach County
              Sheriff&apos;s Office has put its cost at about $240,000 a day when he is there (
              <a href={LEFT_OUT_SOURCES.palmBeach.url} target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
                {LEFT_OUT_SOURCES.palmBeach.label}
              </a>
              ); Police Scotland about £21 million for the July 2025 visit, provisionally (
              <a href={LEFT_OUT_SOURCES.scotland.url} target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
                {LEFT_OUT_SOURCES.scotland.label}
              </a>
              ); the Irish police about €30 million for the September 2026 visit (
              <a href={LEFT_OUT_SOURCES.ireland.url} target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
                {LEFT_OUT_SOURCES.ireland.label}
              </a>
              ).
            </li>
            <li>
              Contracts at the clubs themselves, such as more than $600,000 for golf carts and
              portable toilets at Bedminster from June 2025 (
              <a href={LEFT_OUT_SOURCES.bedminsterContracts.url} target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
                {LEFT_OUT_SOURCES.bedminsterContracts.label}
              </a>
              ) and protection at the clubs when the president is not there.
            </li>
            <li>
              Changes in costs since {DOLLAR_YEAR}, beyond inflation: a newer aircraft fleet or a
              larger protective operation would change the rates.
            </li>
          </ul>
        </section>

        {EXTERNAL_ESTIMATES.length > 0 && (
          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>Other estimates</h2>
            <p className={styles.textBlock}>
              Others have estimated these costs with different methods and periods. None of them feeds
              our estimate.
            </p>
            <div className={styles.tableContainer}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Estimate</th>
                    <th>Amount</th>
                    <th>Covers</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {EXTERNAL_ESTIMATES.map((row) => (
                    <tr key={row.label}>
                      <td>
                        {row.label}
                        {row.note && <div className={styles.cellNote}>{row.note}</div>}
                      </td>
                      <td className={styles.numberCell}>{row.amount}</td>
                      <td>{row.covers}</td>
                      <td className={styles.cellNote}>
                        <SourceLinks sources={[row.source]} />, {row.published}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {TRUMP_PROPERTY_PAYMENTS.length > 0 && (
          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>Payments to Trump&apos;s businesses</h2>
            <p className={styles.textBlock}>
              Some of the money goes to Trump&apos;s own businesses, when the Secret Service pays for
              rooms and other services at his properties. Such payments are travel costs of the kind
              our rates already cover, so they are shown here for who receives them, not added to the
              estimate. Some of them were made outside this term.
            </p>
            <div className={styles.tableContainer}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Payment</th>
                    <th>Amount</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {TRUMP_PROPERTY_PAYMENTS.map((row) => (
                    <tr key={row.label}>
                      <td>
                        {row.label}
                        <div className={styles.cellNote}>{row.covers}</div>
                      </td>
                      <td className={styles.numberCell}>{row.amount}</td>
                      <td className={styles.cellNote}>
                        <SourceLinks sources={[row.source]} />, {row.published}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <Footer current="cost-breakdown" />
      </main>
    </div>
  );
};

export default CostBreakdown;
