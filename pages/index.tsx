/* pages/index.tsx */
import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { GetStaticProps } from 'next';
import { getStatusData } from '../data/status';
import layout from '../styles/layout.module.css';
import styles from '../styles/Home.module.css';
import calendarStyles from '../styles/calendar.module.css';
import contentStyles from '../styles/content-page.module.css';
import useTermDates from '../hooks/useTermDates';
import useHasMounted from '../hooks/useHasMounted';
import {
  calculateGolfStats,
  countedGolfDays,
  getLocationBreakdown,
  getCumulativeGolfSeries,
  getRecentGolfCount,
  getVisitsBreakdown,
  LocationBreakdown,
  CostBreakdown,
  VisitsBreakdown,
} from '../utils/statsCalculator';
import { daysInOfficeThrough, formatLocalISO, getEasternTimeISO } from '../utils/dateHelpers';
import { isCountedGolfDay, isUncountedClubDay, nonTrumpCourse } from '../utils/evidence';
import { runInstant } from '../utils/runClock';
import { DOLLAR_YEAR } from '../data/costModel';
import { CREW_FIRST_TERM, HUFFPOST_FIRST_TERM } from '../data/costBreakdownData';
import { OBAMA_GOLF_PCT, golfRowFor } from '../data/presidentialStats';
import Navbar from '../components/Navbar';
import LiveTrackerBar from '../components/LiveTrackerBar';
import SEO from '../components/SEO';
import Footer from '../components/Footer';
import JsonLd from '../components/JsonLd';
import Hero from '../components/home/Hero';
import StatsGrid from '../components/home/StatsGrid';
import StatPopupBody from '../components/home/StatPopupBody';
import ShareButtons from '../components/home/ShareButtons';
import EmbedCallout from '../components/home/EmbedCallout';
import ComparisonStrip from '../components/home/ComparisonStrip';
import { buildHomeJsonLd } from '../lib/jsonLd/home';
import { Events, TermStart } from '../types';

const TRUMP_TERM_1 = golfRowFor('Trump');
const OBAMA = golfRowFor('Obama');
const BUSH = golfRowFor('Bush');

// Lazy-load heavy, below-the-fold or user-triggered UI so they stay out of
// the initial JS/CSS payload. The custom calendar is still gated on
// `ssr: false` because it depends on the client's ET-anchored "today".
const Calendar = dynamic(() => import('../components/Calendar'), {
  ssr: false,
  loading: () => <div className={calendarStyles.calendarPlaceholder} aria-hidden="true" />,
});
const Modal = dynamic(() => import('../components/Modal'), { ssr: false });

interface HomeProps {
  events: Events;
  termStart: TermStart;
  daysGolfed: number;
  clubDaysNotCounted: number;
  totalCost: number;
  costLow: number;
  costHigh: number;
  daysSinceStart: number;
  /** The build's Eastern Time date; the page uses it until the client knows its own. */
  buildTodayIso: string;
  percentage: string;
  lastGolfDate: string | null;
  lastGolfLocation: string | null;
  locationBreakdown: LocationBreakdown[];
  costBreakdown: CostBreakdown[];
  cumulativeSeries: number[];
  recentGolfCount: number;
  visitsBreakdown: VisitsBreakdown;
}

type ActiveModal =
  | { kind: 'days' }
  | { kind: 'percentage' }
  | { kind: 'cost' }
  | null;

export const getStaticProps: GetStaticProps<HomeProps> = async () => {
  try {
    const statusData = getStatusData();
    const stats = calculateGolfStats(statusData.events, statusData.trips);

    // "Today" is the Eastern Time date, like everywhere else on the site (a
    // UTC date would turn over at 7-8 PM ET); useTermDates counts the same
    // way on the client.
    const termStartISO = formatLocalISO(statusData.termStart);
    const todayISO = getEasternTimeISO(runInstant());
    const daysSinceStart = daysInOfficeThrough(termStartISO, todayISO);
    // UTC-midnight anchors on those dates, for the series helpers.
    const termStartUTC = new Date(termStartISO);
    const todayUTC = new Date(todayISO);

    const percentage = ((stats.daysGolfed / daysSinceStart) * 100).toFixed(1);

    const golfDates = countedGolfDays(statusData.events)
      .map(([date]) => date)
      .reverse();
    const lastGolfDate = golfDates.length > 0 ? golfDates[0] : null;
    const lastGolfLocation =
      lastGolfDate && statusData.events[lastGolfDate]
        ? statusData.events[lastGolfDate].location
        : null;

    const locationBreakdown = getLocationBreakdown(statusData.events);
    const costBreakdown = stats.costs.byRegion;
    const cumulativeSeries = getCumulativeGolfSeries(statusData.events, termStartUTC, todayUTC);
    const recentGolfCount = getRecentGolfCount(statusData.events, todayUTC);
    const visitsBreakdown = getVisitsBreakdown(statusData.events);

    return {
      props: {
        events: statusData.events,
        termStart: {
          year: statusData.termStart.getFullYear(),
          month: statusData.termStart.getMonth() + 1,
          day: statusData.termStart.getDate(),
        },
        daysGolfed: stats.daysGolfed,
        clubDaysNotCounted: stats.clubDaysNotCounted,
        totalCost: stats.totalCost,
        costLow: stats.costLow,
        costHigh: stats.costHigh,
        daysSinceStart,
        buildTodayIso: todayISO,
        percentage,
        lastGolfDate,
        lastGolfLocation,
        locationBreakdown,
        costBreakdown,
        cumulativeSeries,
        recentGolfCount,
        visitsBreakdown,
      },
    };
  } catch {
    return {
      props: {
        events: {},
        termStart: { year: 2025, month: 1, day: 20 },
        daysGolfed: 0,
        clubDaysNotCounted: 0,
        totalCost: 0,
        costLow: 0,
        costHigh: 0,
        daysSinceStart: 1,
        buildTodayIso: '2025-01-20',
        percentage: '0.0',
        lastGolfDate: null,
        lastGolfLocation: null,
        locationBreakdown: [],
        costBreakdown: [],
        cumulativeSeries: [],
        recentGolfCount: 0,
        visitsBreakdown: {
          total: 0,
          notCounted: 0,
          byTier: { reported: 0, daytime: 0, stay: 0, short: 0, arrival: 0, evening: 0 },
          strong: 0,
          independent: 0,
          beforeDecember2025: 0,
          sinceDecember2025: 0,
          byLocation: [],
        },
      },
    };
  }
};

const Home: React.FC<HomeProps> = ({
  events,
  termStart,
  daysGolfed,
  clubDaysNotCounted,
  totalCost,
  costLow,
  costHigh,
  daysSinceStart: ssrDaysSinceStart,
  buildTodayIso,
  lastGolfDate,
  lastGolfLocation,
  locationBreakdown,
  costBreakdown,
  cumulativeSeries,
  recentGolfCount,
  visitsBreakdown,
}) => {
  const hasMounted = useHasMounted();
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  const { daysSinceStart: clientDaysSinceStart, todayIso: clientTodayIso } = useTermDates(termStart);

  const daysSinceStart =
    hasMounted && clientDaysSinceStart !== null ? clientDaysSinceStart : ssrDaysSinceStart;
  const percentage = ((daysGolfed / daysSinceStart) * 100).toFixed(1);
  const formattedTotal = `${Math.round((totalCost || 0) / 1_000_000)} million`;

  // "Today" is the build's Eastern Time date until the client knows its own,
  // so the server HTML and the first client render agree (the answer, the
  // title, the structured data and "days ago"); then the client's date.
  const todayIso = hasMounted && clientTodayIso ? clientTodayIso : buildTodayIso;
  const todayEvent = events[todayIso];
  // Only a counted golf day is a YES (utils/evidence.ts).
  const answerToday = !!todayEvent && isCountedGolfDay(todayEvent);
  // A day at a course that is not his (East Potomac) names the course, in
  // the yes and in the evening line.
  const todayCourse = nonTrumpCourse(todayEvent);
  // A club visit today that does not count: an evening event or arrival.
  const eveningVisitLocation =
    todayEvent && isUncountedClubDay(todayEvent) ? todayEvent.location : null;
  const daysSinceLastGolf = lastGolfDate
    ? Math.max(0, Math.round((Date.parse(`${todayIso}T00:00:00Z`) - Date.parse(`${lastGolfDate}T00:00:00Z`)) / 86_400_000))
    : null;

  const homeSchemas = useMemo(
    () =>
      buildHomeJsonLd({
        isGolfingToday: answerToday,
        todayCourse,
        daysGolfed,
        daysSinceStart,
        percentage,
        formattedTotalCost: formattedTotal,
        locationBreakdown,
        independentDays: visitsBreakdown.independent,
      }),
    [answerToday, todayCourse, daysGolfed, daysSinceStart, percentage, formattedTotal, locationBreakdown, visitsBreakdown.independent]
  );

  const closeModal = useCallback(() => setActiveModal(null), []);
  const openDays = useCallback(() => setActiveModal({ kind: 'days' }), []);
  const openPercentage = useCallback(() => setActiveModal({ kind: 'percentage' }), []);
  const openCost = useCallback(() => setActiveModal({ kind: 'cost' }), []);

  // The title (also og:title and twitter:title) says what the description
  // says: the calendar logs where he was, not whether he played.
  const dynamicTitle = answerToday
    ? `YES, Trump Has Been at ${todayCourse ? 'a Golf Course' : 'One of His Golf Clubs'} Today | Live Presidential Golf Tracker`
    : 'NO, Trump Has No Golf Day Logged Today | Live Presidential Golf Tracker';
  // answerToday is the build's answer at SSR, so crawlers see the right
  // YES/NO. "No" claims only what is counted: he may still be at a club,
  // after 3 PM local time or at Doral, which counts only when golf is
  // reported.
  const costText = `~$${Math.round(totalCost / 1_000_000)}M in estimated taxpayer travel costs`;
  const dynamicDescription = answerToday
    ? `Yes, Trump has been at ${todayCourse ? `a golf course (${todayCourse})` : 'one of his golf clubs'} today. ${daysGolfed} golf days this term (${percentage}% of days), ${costText}. Live tracker, updated through the day.`
    : `No, Trump has no golf day logged today. ${daysGolfed} golf days this term (${percentage}% of days), ${costText}. Live tracker, updated through the day.`;

  const modalTitle = (() => {
    if (!activeModal) return '';
    switch (activeModal.kind) {
      case 'days':
        return 'Golf Days: Evidence and Locations';
      case 'percentage':
        return 'Presidential Comparison';
      case 'cost':
        return 'Estimated Cost by Destination';
    }
  })();

  return (
    <div className={layout.container}>
      <SEO title={dynamicTitle} description={dynamicDescription} />
      <JsonLd schemas={homeSchemas} />

      <LiveTrackerBar isGolfingToday={answerToday} hasMounted={hasMounted} />
      <Navbar />

      <main className={layout.main}>
        <Hero
          isGolfingToday={answerToday}
          todayCourse={todayCourse}
          eveningVisitLocation={eveningVisitLocation}
          hasMounted={hasMounted}
          daysGolfed={daysGolfed}
          daysSinceStart={daysSinceStart}
          daysSinceLastGolf={daysSinceLastGolf}
          lastGolfLocation={lastGolfLocation}
        />

        <p className={styles.transparencyNotice}>
          <strong>Note:</strong> A day counts when the president&apos;s{' '}
          <a
            href="https://rollcall.com/factbase/trump/topic/calendar"
            target="_blank"
            rel="noopener noreferrer"
          >
            public schedule
          </a>{' '}
          logs him at one of his golf clubs during the day, or golf is reported. It records presence,
          not confirmed rounds: he may be on site without playing. Evening-only visits (dinners,
          fundraisers, evening arrivals) are tracked separately as club visits without golf
          {clubDaysNotCounted > 0 ? ` (${clubDaysNotCounted} so far)` : ''}: shown on the calendar,
          not counted as golf days. Trump National Doral, a
          resort that mostly hosts events, counts only when an independent source reports golf.{' '}
          <Link href="/about/#data-quality" className={styles.transparencyLink}>
            Full methodology &rarr;
          </Link>
        </p>

        <h2 className={styles.sectionEyebrow}>Second-term tracker</h2>
        <StatsGrid
          daysGolfed={daysGolfed}
          clubVisitsWithoutGolf={clubDaysNotCounted}
          daysSinceStart={daysSinceStart}
          percentage={percentage}
          totalCost={totalCost}
          costLow={costLow}
          costHigh={costHigh}
          locationBreakdown={locationBreakdown}
          cumulativeSeries={cumulativeSeries}
          recentGolfCount={recentGolfCount}
          obamaPct={OBAMA_GOLF_PCT}
          independentDays={visitsBreakdown.independent}
          onOpenDays={openDays}
          onOpenPercentage={openPercentage}
          onOpenCost={openCost}
        />

        <ComparisonStrip trumpTerm2Pct={percentage} />

        <ShareButtons percentage={percentage} daysGolfed={daysGolfed} totalCost={totalCost} />

        <section className={contentStyles.sectionCard}>
          <h2 className={styles.contextTitle}>The Cost of Leisure</h2>
          <p className={styles.contextText}>
            A presidential golf trip is a logistical operation: Air Force One and cargo planes,
            Coast Guard patrols, and the agents who protect him. We estimate that this term&apos;s
            trips to his clubs have cost taxpayers about{' '}
            <strong>${Math.round(totalCost / 1_000_000)} million</strong>, between $
            {Math.round(costLow / 1_000_000)} million and ${Math.round(costHigh / 1_000_000)} million
            in {DOLLAR_YEAR} dollars.
          </p>
          <p className={styles.contextText}>
            In his first term, HuffPost{' '}
            <a href={TRUMP_TERM_1.source.url} target="_blank" rel="noopener noreferrer" className={styles.contextLink}>
              counted {TRUMP_TERM_1.count} days
            </a>{' '}
            at his own golf courses and{' '}
            <a href={HUFFPOST_FIRST_TERM.url} target="_blank" rel="noopener noreferrer" className={styles.contextLink}>
              put the cost
            </a>{' '}
            of that golf travel at <strong>$151.5 million</strong>. The Secret Service
            spent at least <strong>$1.75 million</strong> at Trump properties from 2016 on, according
            to{' '}
            <a href={CREW_FIRST_TERM.url} target="_blank" rel="noopener noreferrer" className={styles.contextLink}>
              CREW
            </a>
            .
            <br />
            <Link href="/cost-breakdown/" className={styles.contextLink}>
              View Full Trump Golf Cost Breakdown &rarr;
            </Link>
          </p>
          <p className={styles.contextText}>
            How does that compare with other presidents? Obama played {OBAMA.count} rounds of golf in
            eight years, about {OBAMA_GOLF_PCT}% of his days, and George W. Bush played {BUSH.count},
            the last in 2003. Those count rounds, not days at a club, so the comparison page shows what
            each count measures and where it comes from.
            <br />
            <Link href="/comparison/" className={styles.contextLink}>
              Compare Trump vs Other Presidents Golf Stats &rarr;
            </Link>
          </p>
        </section>

        <Calendar
          events={events}
          termStart={termStart}
          daysSinceStart={daysSinceStart}
          daysGolfed={daysGolfed}
        />

        <EmbedCallout />

        <Modal
          open={activeModal !== null}
          onOpenChange={(open) => {
            if (!open) closeModal();
          }}
          title={modalTitle}
        >
          {activeModal?.kind === 'days' && (
            <StatPopupBody
              kind="days"
              costBreakdown={costBreakdown}
              visitsBreakdown={visitsBreakdown}
              daysGolfed={daysGolfed}
              totalCost={totalCost}
              costLow={costLow}
              costHigh={costHigh}
              percentage={percentage}
            />
          )}
          {activeModal?.kind === 'percentage' && (
            <StatPopupBody
              kind="percentage"
              costBreakdown={costBreakdown}
              visitsBreakdown={visitsBreakdown}
              daysGolfed={daysGolfed}
              totalCost={totalCost}
              costLow={costLow}
              costHigh={costHigh}
              percentage={percentage}
            />
          )}
          {activeModal?.kind === 'cost' && (
            <StatPopupBody
              kind="cost"
              costBreakdown={costBreakdown}
              visitsBreakdown={visitsBreakdown}
              daysGolfed={daysGolfed}
              totalCost={totalCost}
              costLow={costLow}
              costHigh={costHigh}
              percentage={percentage}
            />
          )}
        </Modal>

        <Footer current="home" variant="full" />
      </main>
    </div>
  );
};

export default Home;
