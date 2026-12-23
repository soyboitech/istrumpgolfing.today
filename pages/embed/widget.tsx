// pages/embed/widget.tsx
//
// Iframe-friendly widget rendered standalone (no nav/footer/tracker bar).
// Other sites embed via:
//   <iframe src="https://istrumpgolfing.today/embed/widget/" width="360" height="220" />
//
// The card spans the full iframe — the embedder controls sizing through
// iframe attributes, not internal CSS. Click anywhere routes to the live
// site via target="_top" so the iframe doesn't trap navigation.

import { GetStaticProps } from 'next';
import Head from 'next/head';
import { getStatusData } from '../../data/status';
import { calculateGolfStats } from '../../utils/statsCalculator';
import useTermDates from '../../hooks/useTermDates';
import useHasMounted from '../../hooks/useHasMounted';
import { Events, TermStart } from '../../types';
import { isCountedGolfDay } from '../../utils/evidence';
import { SITE_URL } from '../../utils/constants';
import { daysInOfficeThrough, formatLocalISO, getEasternTimeISO } from '../../utils/dateHelpers';
import { runInstant } from '../../utils/runClock';
import styles from '../../styles/embedWidget.module.css';

interface WidgetProps {
  events: Events;
  termStart: TermStart;
  daysGolfed: number;
  /** Club visits without golf: evening events and evening arrivals (utils/evidence.ts). */
  clubVisitsWithoutGolf: number;
  totalCost: number;
  daysSinceStart: number;
  /** The build's Eastern Time date; the widget uses it until the client knows its own. */
  buildTodayIso: string;
  percentage: string;
}

export const getStaticProps: GetStaticProps<WidgetProps> = async () => {
  const data = getStatusData();
  const stats = calculateGolfStats(data.events, data.trips);

  // Eastern Time calendar date, as everywhere else on the site.
  const todayIso = getEasternTimeISO(runInstant());
  const daysSinceStart = daysInOfficeThrough(formatLocalISO(data.termStart), todayIso);
  const percentage = ((stats.daysGolfed / daysSinceStart) * 100).toFixed(1);

  return {
    props: {
      events: data.events,
      termStart: {
        year: data.termStart.getFullYear(),
        month: data.termStart.getMonth() + 1,
        day: data.termStart.getDate(),
      },
      daysGolfed: stats.daysGolfed,
      clubVisitsWithoutGolf: stats.clubDaysNotCounted,
      totalCost: stats.totalCost,
      daysSinceStart,
      buildTodayIso: todayIso,
      percentage,
    },
  };
};

const Widget: React.FC<WidgetProps> = ({
  events,
  termStart,
  daysGolfed,
  clubVisitsWithoutGolf,
  totalCost,
  daysSinceStart: ssrDaysSince,
  buildTodayIso,
  percentage: ssrPct,
}) => {
  const hasMounted = useHasMounted();
  const { daysSinceStart: clientDaysSince, todayIso: clientTodayIso } = useTermDates(termStart);

  const daysSinceStart =
    hasMounted && clientDaysSince !== null ? clientDaysSince : ssrDaysSince;
  const percentage = hasMounted
    ? ((daysGolfed / daysSinceStart) * 100).toFixed(1)
    : ssrPct;
  const costM = (totalCost / 1_000_000).toFixed(0);
  // The build's answer until the client knows today's date, so the server
  // HTML shows the right YES/NO.
  const todayEvent = events[hasMounted && clientTodayIso ? clientTodayIso : buildTodayIso];
  const isYes = !!todayEvent && isCountedGolfDay(todayEvent);

  return (
    <>
      <Head>
        <title>Trump Golf Tracker: Live Widget</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="description" content="Embeddable live widget for Is Trump Golfing Today?" />
      </Head>
      <a
        href={SITE_URL}
        target="_top"
        rel="noopener"
        className={styles.card}
        aria-label="Open the full Is Trump Golfing Today tracker"
      >
        <div className={styles.eyebrow}>Is Trump golfing today?</div>
        <div
          className={`${styles.answer} ${isYes ? styles.answerYes : styles.answerNo}`}
          aria-live="polite"
        >
          {isYes ? 'Yes.' : 'No.'}
        </div>
        <div className={styles.statsRow}>
          <span>
            <strong>{daysGolfed}</strong> golf days
          </span>
          <span className={styles.dot}>·</span>
          {/* Tracked beside the golf days, never added to them. " without
              golf" is dropped in a narrow iframe (embedWidget.module.css). */}
          {clubVisitsWithoutGolf > 0 && (
            <>
              <span>
                <strong>+{clubVisitsWithoutGolf}</strong> club visit{clubVisitsWithoutGolf === 1 ? '' : 's'}
                <span className={styles.wideOnly}> without golf</span>
              </span>
              <span className={styles.dot}>·</span>
            </>
          )}
          <span>
            <strong>{percentage}%</strong> of term
          </span>
          <span className={styles.dot}>·</span>
          <span>
            <strong>~${costM}M</strong> est. cost
          </span>
        </div>
        <div className={styles.cta}>
          View live tracker <span aria-hidden="true">→</span>
        </div>
      </a>
    </>
  );
};

export default Widget;
