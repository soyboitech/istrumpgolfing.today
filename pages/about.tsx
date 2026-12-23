import Head from 'next/head';
import Link from 'next/link';
import { GetStaticProps } from 'next';
import Navbar from '../components/Navbar';
import LiveTrackerBar from '../components/LiveTrackerBar';
import SEO from '../components/SEO';
import Footer from '../components/Footer';
import layout from '../styles/layout.module.css';
import styles from '../styles/content-page.module.css';
import { getStatusData } from '../data/status';
import correctionsJson from '../data/corrections.json';
import calendarSummary from '../data/calendar-summary.json';
import { DOLLAR_YEAR } from '../data/costModel';
import {
  calculateGolfStats,
  getClubHours,
  getEvidenceWindows,
  getVisitsBreakdown,
  getWeekendShare,
  type ClubHours,
  type ClubVisitCosting,
  type ClubVisitsWithoutGolf,
  type EvidenceWindows,
  type TierCounts,
  type WeekendShare,
} from '../utils/statsCalculator';
import { EVIDENCE_TIERS, TIER_INFO } from '../utils/evidence';
import { DRIVE_MINUTES } from '../utils/calendar';
import { formatLocalISO, formatShortDate, getEasternTimeISO } from '../utils/dateHelpers';
import { runInstant } from '../utils/runClock';

interface CorrectionRow {
  changed: string;
  date: string;
  action: string;
  from?: string;
  to?: string;
  reason: string;
}

interface AboutProps {
  byTier: TierCounts;
  counted: number;
  notCounted: number;
  /** Club visits without golf, one by one, with how the cost estimate treats each. */
  clubVisits: ClubVisitsWithoutGolf;
  clubHours: ClubHours;
  weekends: WeekendShare;
  /** Counted days, and those with golf reported or a logged daytime visit,
   * with and without the news links added by hand (getEvidenceWindows). */
  window: EvidenceWindows;
  /** Individual corrections, newest first, without the bulk label merge. */
  corrections: CorrectionRow[];
  /** Days relabelled from "Mar-a-Lago" to "West Palm Beach, FL" in the label merge. */
  mergedLabels: number;
  /** How soon after the press pool logged him leaving the White House, or
   * before it logged him back, a move filed under Bedminster counts at the
   * Virginia club (refileDrives). */
  driveMinutes: number;
}

/**
 * Dates the calendar alone makes golf days, as the sync derived them: a day
 * added by hand from a news link counts "on the calendar alone" only if it
 * is one of these.
 */
const calendarGolfDates: ReadonlySet<string> = new Set(calendarSummary.golfDates);

export const getStaticProps: GetStaticProps<AboutProps> = async () => {
  const { events, trips, termStart } = getStatusData();
  const breakdown = getVisitsBreakdown(events);
  const { clubVisits } = calculateGolfStats(events, trips);
  const all = correctionsJson as CorrectionRow[];
  const isMerge = (c: CorrectionRow) => c.from === 'Mar-a-Lago' && c.to === 'West Palm Beach, FL';
  return {
    props: {
      byTier: breakdown.byTier,
      counted: breakdown.total,
      notCounted: breakdown.notCounted,
      clubVisits,
      clubHours: getClubHours(events),
      weekends: getWeekendShare(events, formatLocalISO(termStart), getEasternTimeISO(runInstant())),
      window: getEvidenceWindows(events, calendarGolfDates),
      corrections: all.filter((c) => !isMerge(c)),
      mergedLabels: all.filter(isMerge).length,
      driveMinutes: DRIVE_MINUTES,
    },
  };
};

const percent = (part: number, whole: number): string =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : 'n/a';

const clock = (hhmm: string | null): string => {
  if (!hhmm) return 'n/a';
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/** How the cost estimate treats a club visit without golf, for the table. */
const CLUB_VISIT_COST_NOTE: Record<ClubVisitCosting, string> = {
  trip: 'In a trip charged in the central estimate',
  local: 'Near Washington: not costed, like every outing there',
  highOnly: 'Trip with no golf day: charged in the high estimate only',
  none: 'Not in a costed trip',
};

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

const describeCorrection = (c: CorrectionRow): string => {
  if (c.action === 'relabelled') return `${c.from} \u2192 ${c.to}`;
  if (c.action === 'removed') return `Removed (was ${c.from})`;
  return `Added (${c.to})`;
};

/**
 * About & Methodology Page
 *
 * Explains the purpose, methodology, and data sources for the Trump golf tracker.
 * Refactored to match the main site design.
 */
const About = ({
  byTier,
  counted,
  notCounted,
  clubVisits,
  clubHours,
  weekends,
  window,
  corrections,
  mergedLabels,
  driveMinutes,
}: AboutProps) => {
  return (
    <div className={layout.container}>
      <SEO
        title="About - Is Trump Golfing Today? Methodology & Sources"
        description="How we track Trump's golf-club days from the public presidential schedule and independent reports, what counts as a golf day, how we estimate the taxpayer cost, and what we have corrected."
        path="/about/"
      />

      <Head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              "itemListElement": [{
                "@type": "ListItem",
                "position": 1,
                "name": "Home",
                "item": "https://istrumpgolfing.today"
              }, {
                "@type": "ListItem",
                "position": 2,
                "name": "About",
                "item": "https://istrumpgolfing.today/about/"
              }]
            })
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Article",
              "headline": "About the Trump Golf Tracker - Methodology & Sources",
              "description": "Learn how we track Trump's golf-club days, how we estimate the costs, and the sources we use.",
              "author": {
                "@type": "Organization",
                "name": "Is Trump Golfing Today?",
                "url": "https://istrumpgolfing.today"
              },
              "publisher": {
                "@type": "Organization",
                "name": "Is Trump Golfing Today?",
                "url": "https://istrumpgolfing.today",
                "logo": {
                  "@type": "ImageObject",
                  "url": "https://istrumpgolfing.today/files/fav/favicon-512.png"
                }
              },
              "datePublished": "2025-01-20",
              "mainEntityOfPage": "https://istrumpgolfing.today/about/"
            })
          }}
        />
      </Head>

      <LiveTrackerBar />
      <Navbar />

      <main className={layout.main}>
        <h1 className={layout.pageTitle}>About the Trump Golf Tracker</h1>

        {/* Mission & Context Section */}
        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Our Mission</h2>
          <p className={styles.textBlock}>
            Is Trump Golfing Today? is a non-partisan, fact-based tracker that documents Donald Trump's golf outings during
            his presidency. Our goal is to provide transparent, verifiable data about how the president spends his time and
            how much it costs taxpayers.
          </p>

          <h3 className={styles.sectionSubtitle}>
            Why This Matters
          </h3>
          <p className={styles.textBlock}>
            Presidential time and taxpayer money are matters of public interest. Donald Trump frequently criticized President
            Obama for playing golf, and told voters he would not have time for golf if elected. Tracking whether these promises
            align with actions is a fundamental aspect of governmental accountability.
          </p>

          <h3 className={styles.sectionSubtitle}>
            Trump's Own Words
          </h3>
          <ul className={styles.contentList}>
            <li>
              "I'm going to be working for you, I'm not going to have time to go play golf." (<a href="https://www.politico.com/story/2017/02/trump-obama-golf-235217" target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>Trump, August 2016</a>)
            </li>
            <li>
              "I would rarely leave the White House because there's so much work to be done." (<a href="https://thehill.com/blogs/in-the-know/245884-trump-i-would-rarely-leave-the-white-house/" target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>Trump, 2015</a>)
            </li>
            <li>
              "Can you believe that, with all of the problems and difficulties facing the U.S., President Obama spent the day playing golf?" (<a href="https://x.com/realdonaldtrump/status/521813597799067648" target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>Trump tweet, October 2014</a>)
            </li>
          </ul>
        </section>

        {/* Methodology Section */}
        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Methodology</h2>

          <h3 className={styles.sectionSubtitle}>How the data is collected</h3>
          <p className={styles.textBlock}>
            The tracker is automated. Every hour or two a scheduled job downloads the{' '}
            <a
              href="https://rollcall.com/factbase/trump/topic/calendar/"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.orangeLink}
            >
              Factbase presidential calendar
            </a>{' '}
            (Roll Call), which combines the White House&apos;s published schedule with the travelling
            press pool&apos;s log of where the president went and when. A script then finds the days
            on which the calendar logs him at one of his golf clubs, labels each day with that club,
            records the logged arrival and departure times, and rebuilds the trips behind those days.
            Nobody checks each day by hand before it appears on the site.
          </p>
          <ul className={styles.contentList}>
            <li>
              <strong>Only what has happened counts.</strong> Forecast entries (&ldquo;TBD&rdquo;),
              cancelled events and notes without a time are ignored. For today, only the press
              pool&apos;s log counts, not the schedule the White House published the evening
              before, so the site cannot say &ldquo;yes&rdquo; from a plan.
            </li>
            <li>
              <strong>The calendar must show him at the club.</strong> That means a press pool
              report about him there, an arrival or departure with a time, golf, or a night at a
              club resort. A planned event at a club, or a press-office notice filed from one (a
              &ldquo;lid&rdquo; or a call time), is not enough on its own. Once a day is over, the
              White House schedule&apos;s timed arrivals and departures count too; each day records
              whether the press pool logged it.
            </li>
            <li>
              <strong>The label is the club he was logged at.</strong> A day is never labelled from
              another stop that day. A club the script does not know stops the update until someone
              adds it. One filing error is undone before Factbase corrects it. Bedminster, New
              Jersey, is a flight from the White House, but Factbase has filed parts of visits to
              his club near Washington under it on several days. So an arrival filed under
              Bedminster that the press pool logged at most {driveMinutes} minutes after it logged
              him leaving the White House counts at the club near Washington (labelled Washington,
              DC), and so does a departure filed there that the pool logged at most {driveMinutes}{' '}
              minutes before it logged him back. Either way, the pool must have logged no other
              arrival or departure of his in between (the same one logged again is not another), and
              an entry that says he arrived at or left some other place stays as Factbase filed it.
              A stop (&ldquo;stops at &hellip;&rdquo;) counts as an arrival whatever place it names,
              but one filed under either club may come between his leaving the White House and an
              arrival filed under Bedminster.
            </li>
            <li>
              <strong>Calendar days are re-checked on every run.</strong> When Factbase corrects an
              entry, the day is relabelled or removed and the change is recorded in the corrections
              log below.
            </li>
            <li>
              <strong>Some days were added by hand</strong> from news reports, photos or posts, mostly
              in early 2025. They link to that source and are never changed automatically.
            </li>
          </ul>

          <h3 id="counting" className={styles.sectionSubtitle}>
            What counts as a golf day
          </h3>
          <p className={styles.textBlock}>
            A day counts when the calendar logs him at one of his golf clubs during the day, or when
            golf is reported. It records <strong>presence at a club, not confirmed rounds</strong>:
            the White House rarely says whether he played. Each day falls in one of these groups:
          </p>
          <div className={styles.tableContainer}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Evidence</th>
                  <th>What it means</th>
                  <th>Days</th>
                </tr>
              </thead>
              <tbody>
                {EVIDENCE_TIERS.map((tier) => (
                  <tr key={tier}>
                    <td>
                      {TIER_INFO[tier].label}
                      {!TIER_INFO[tier].counted && ' (not counted)'}
                    </td>
                    <td>{TIER_INFO[tier].description}</td>
                    <td>{byTier[tier]}</td>
                  </tr>
                ))}
                <tr className={styles.tableTotalRow}>
                  <td>Counted golf days</td>
                  <td>Everything above except evening-only days</td>
                  <td>{counted}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className={styles.textBlock}>
            <strong>Why evenings are not counted.</strong> On {notCounted} days the only thing
            logged is an evening at a club: a dinner, fundraiser or reception, or arriving at
            Bedminster or a Scottish or Irish resort late in the day to spend the night. These are
            visits, but not golf days, so they are shown on the calendar (outlined) and left out of
            the count, the percentages and the comparisons with other presidents. They are tracked
            separately, as club visits without golf (below). The cutoff is a first arrival at or
            after 3 PM local time. A day still counts if golf is reported that day.
          </p>
          <p className={`${styles.textBlock} ${styles.noteText}`}>
            Each calendar day counts at most once. Days spent only at Mar-a-Lago, which has no golf
            course, are not counted. Trump National Doral is a resort that mostly hosts events, so a
            Doral day counts only when an independent source reports golf.
          </p>

          <h3 id="club-visits" className={styles.sectionSubtitle}>
            Club visits without golf
          </h3>
          <p className={styles.textBlock}>
            There are two ways to count: every day at one of his golf clubs, or only the days that
            could have been golf days. The headline counts golf days. The other club days are
            tracked here, because a visit to a club takes the same motorcade, aircraft and
            protection whether or not he plays. So far there are{' '}
            <strong>{clubVisits.total}</strong>: {plural(clubVisits.eveningEvents, 'evening event', 'evening events')}{' '}
            (dinners, fundraisers, receptions) and{' '}
            {plural(clubVisits.eveningArrivals, 'evening arrival', 'evening arrivals')} at a club
            resort to spend the night. With the {counted} golf days, that makes{' '}
            <strong>{counted + clubVisits.total} days at a golf club</strong>.
          </p>
          <p className={styles.textBlock}>
            <strong>What they cost.</strong> The cost estimate charges whole trips, days without
            golf included, so most of these days are already in it:{' '}
            {plural(clubVisits.costing.trip, 'is', 'are')} in trips charged in the central
            estimate; {plural(clubVisits.costing.local, 'was an evening', 'were evenings')} at his
            club near Washington, which is reached by motorcade and not costed, like every outing
            there
            {clubVisits.costing.highOnly > 0 && (
              <>
                ; and {plural(clubVisits.costing.highOnly, 'was', 'were')} on a trip with no golf
                day, which is charged in the high estimate only
              </>
            )}
            {clubVisits.costing.none > 0 && (
              <>
                ; and {plural(clubVisits.costing.none, 'is', 'are')} in no trip the estimate counts
              </>
            )}
            . See the <Link href="/cost-breakdown/#methodology" className={styles.orangeLink}>cost page</Link>.
          </p>
          {clubVisits.visits.length > 0 && (
            <div className={styles.tableContainer}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Club</th>
                    <th>What was logged</th>
                    <th>In the cost estimate</th>
                  </tr>
                </thead>
                <tbody>
                  {clubVisits.visits.map((visit) => (
                    <tr key={visit.date}>
                      <td>{formatShortDate(visit.date)}</td>
                      <td>{visit.venue ?? visit.location}</td>
                      <td>
                        {visit.kind === 'evening' ? 'Evening event' : 'Evening arrival to spend the night'}
                        {visit.arrival && `, arrived ${clock(visit.arrival)} ET`}
                      </td>
                      <td>{CLUB_VISIT_COST_NOTE[visit.costing]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className={`${styles.textBlock} ${styles.noteText}`}>
            Times are Eastern Time. The 3 PM cutoff is local time, so an arrival in Scotland,
            Ireland or California shows an Eastern time five hours earlier or three hours later
            than the local one.
          </p>

          <h3 className={styles.sectionSubtitle}>What the calendar shows</h3>
          <ul className={styles.contentList}>
            <li>
              On the {clubHours.visits} days with both an arrival and a departure logged, he spent
              about <strong>{clubHours.totalHours.toLocaleString('en-US')} hours</strong> at his
              clubs; the median stay was{' '}
              <strong>{clubHours.medianHours === null ? 'n/a' : `${clubHours.medianHours.toFixed(1)} hours`}</strong>{' '}
              and the median arrival {clock(clubHours.medianArrival)} Eastern Time.
            </li>
            <li>
              <strong>
                {weekends.weekendDaysGolfed} of {weekends.weekendDays}
              </strong>{' '}
              Saturdays and Sundays of the term were golf days, and {weekends.weekendGolfDays} of the{' '}
              {counted} golf days fell on a weekend. {weekends.weekendsGolfed} of the{' '}
              {weekends.weekends} weekends had at least one golf day.
            </li>
          </ul>
        </section>

        {/* Data Quality & Known Limitations */}
        <section id="data-quality" className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Data Quality &amp; Known Limitations</h2>

          <h3 className={styles.sectionSubtitle}>What we count vs. what actually happened</h3>
          <p className={styles.textBlock}>
            Our headline number is{' '}
            <strong>days at a Trump golf club</strong>, not{' '}
            <strong>confirmed rounds played</strong>. We use club days because that&apos;s what
            the public record consistently shows; actual rounds and scores are rarely disclosed.
            The cost of a trip does not depend on whether he picks up a club: Air Force One, the
            Secret Service and the Coast Guard are deployed either way.
          </p>
          <p className={styles.textBlock}>
            The &ldquo;Tap for breakdown&rdquo; popup on the home page splits the days by the
            strength of the evidence, from golf reported by an independent source to a short or
            partly logged visit (see the table above).
          </p>

          <h3 className={styles.sectionSubtitle}>Days since December 1, 2025</h3>
          <p className={styles.textBlock}>
            Earlier versions of this site marked every day from December 1, 2025 on as unverified,
            saying the calendar had begun posting visits &ldquo;days or weeks after the
            date&rdquo;. The record does not bear that out. Copies of the calendar that this
            site saved at the time already show the press pool&apos;s arrival and departure
            times for the December 20&ndash;23, 2025 club visits on December 24; the site itself
            did not pick them up until January 12, 2026, because its own update process had
            stalled. Since mid-May 2026, when the automatic update moved to a scheduled job that
            runs through the day, club days have usually appeared here the same day or the next.
            What does arrive early is the White House&apos;s published schedule for the coming day,
            which the site does not count on the day itself (see the rules above).
          </p>
          <p className={styles.textBlock}>
            The evidence for these days is of the same kind as before: {window.since.strong} of the{' '}
            {window.since.counted} counted days since December 1, 2025
            ({percent(window.since.strong, window.since.counted)}) have golf reported or a logged
            daytime visit, against {window.middle.strong} of {window.middle.counted} (
            {percent(window.middle.strong, window.middle.counted)}) from May to November 2025. Only
            the first months of the term score higher ({window.early.strong} of{' '}
            {window.early.counted}, or {window.early.calendarStrong} of {window.early.calendarCounted} on
            the calendar alone, without the news links added by hand for most of those days). Most of them were day visits to
            his clubs in Florida, where the calendar logs when he arrived and left; fewer were days
            at Bedminster or abroad, where he stays at the club, so the calendar seldom logs a
            daytime arrival or his play. The calendar on the home page now marks each day by
            the strength of its evidence rather than its date. The cost page still shows the share
            of the estimate from trips that began on or after December 1, 2025, for comparison with
            earlier versions of the site.
          </p>
          <p className={styles.textBlock}>
            If you have a primary source (photo, pool report, news article) that confirms or
            disputes one of these dates, please{' '}
            <a href="mailto:mail@istrumpgolfing.today" className={styles.orangeLink}>
              email us
            </a>; we&apos;ll add it.
          </p>

          <h3 className={styles.sectionSubtitle}>What we don&apos;t know</h3>
          <ul className={styles.contentList}>
            <li>
              <strong>Whether each day was actually a round of golf.</strong> Some daytime visits
              are for lunch, meetings or events at the property. Evening-only visits are already
              left out of the count.
            </li>
            <li>
              <strong>Scores and number of holes.</strong> The White House does not disclose these,
              and we don&apos;t guess.
            </li>
            <li>
              <strong>Whether the calendar is complete.</strong> A visit is missing until someone
              reports it if Factbase has not entered it, or if the press pool did not log it and the
              White House schedule gives no time for his arrival, departure or golf there. Any other
              event the schedule lists at a club, such as a lunch, is not enough on its own.
            </li>
            <li>
              <strong>True taxpayer cost for any single trip.</strong> Our cost figures are
              modeled from the GAO&apos;s audit of four 2017 Mar-a-Lago trips. Trips to other
              destinations use GAO&apos;s figures scaled by flying time, or published estimates and
              records, not itemized receipts, which is why we publish a range.
            </li>
          </ul>

          <p className={`${styles.textBlock} ${styles.noteText}`}>
            We document these limitations openly because the goal of this tracker is
            transparency, not advocacy. If something here is wrong, we want to fix it;
            please email{' '}
            <a href="mailto:mail@istrumpgolfing.today" className={styles.orangeLink}>
              mail@istrumpgolfing.today
            </a>
            .
          </p>
        </section>

        {/* Cost Section */}
        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Cost Calculations</h2>
          <p className={styles.textBlock}>Our cost estimate is built per trip, the way GAO reports it:</p>
          <ul className={styles.contentList}>
            <li>
              <strong>GAO-19-178:</strong> the Government Accountability Office counted $13.6 million
              for four 2017 trips to Mar-a-Lago (14 days), about $3.4 million per trip, in fiscal-year
              2017 dollars and excluding salaries and classified costs.
            </li>
            <li>
              <strong>Trips, not days:</strong> each trip is charged its round-trip flights once,
              plus a cost for every day on the ground, including travel days without golf.
              Bedminster is the exception: its central rate is HuffPost&apos;s $1.1 million a trip,
              whatever its length. Outings to his club near Washington are listed but not costed
              (see the cost page).
            </li>
            <li>
              <strong>A range, not a point:</strong> the low estimate counts only trips with golf
              reported or a logged daytime visit, at the lowest defensible rates; the high estimate
              counts every trip with any club day, at the highest. Totals are rounded and stated in{' '}
              {DOLLAR_YEAR} dollars.
            </li>
          </ul>
          <p className={styles.textBlock}>
            The{' '}
            <Link href="/cost-breakdown/" className={styles.orangeLink}>
              cost breakdown
            </Link>{' '}
            gives every rate with its source, the trips behind the total, and the share from trips
            that also had official or political business.
          </p>

          <h3 className={styles.sectionSubtitle}>
            Cost Components
          </h3>
          <p className={styles.textBlock}>
            Following GAO, the estimate counts what the trips add to federal spending:
          </p>
          <ul className={styles.contentList}>
            <li>
              Air Force One and the support flights (the Air Force put the VC-25A at about $178,000
              per flight hour in fiscal 2021, according to{' '}
              <a href="https://www.twz.com/45066/here-is-what-the-vc-25a-air-force-one-jets-now-cost-per-hour-to-fly" target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
                The War Zone
              </a>
              )
            </li>
            <li>C-17 cargo planes that carry the motorcade, and helicopter flights</li>
            <li>Coast Guard boats guarding coastal properties</li>
            <li>Travel, lodging and meals for the Secret Service, the military and advance teams</li>
          </ul>
          <p className={styles.textBlock}>
            It leaves out the salaries of the people who travel, classified costs, and what local
            police and other countries spend.
          </p>
        </section>

        {/* Data & Integrity Section */}
        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Data Sources & Verification</h2>
          <p className={styles.textBlock}>
            Every day links to its source. Most link to the{' '}
            <a href="https://rollcall.com/factbase/trump/topic/calendar/" target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
              Factbase presidential calendar
            </a>
            , which compiles the White House&apos;s published schedule and the travelling press
            pool&apos;s reports; the times it logs for the day are shown with it on the calendar. Some
            days, mostly from the first months of 2025, were added by hand from a news report, photo,
            video or post and link to that instead. We do not use flight tracking or other sources,
            and a day is not checked against a second source before it appears.
          </p>

          <h3 className={styles.sectionSubtitle}>
            Accuracy & Corrections
          </h3>
          <p className={styles.textBlock}>
            If you find an error in our data, please email us at{' '}
            <a href="mailto:mail@istrumpgolfing.today" className={styles.orangeLink}>
              mail@istrumpgolfing.today
            </a>{' '}
            with:
          </p>
          <ul className={styles.contentList}>
            <li>The specific date in question</li>
            <li>What you believe is incorrect</li>
            <li>A link to a credible source supporting the correction</li>
          </ul>
          <p className={styles.textBlock}>We review all submissions and issue corrections when warranted.</p>

          <h3 id="corrections" className={styles.sectionSubtitle}>
            Corrections log
          </h3>
          <p className={styles.textBlock}>
            Since February 4, 2026, every day the tracker has removed, relabelled or added more than
            a week late is recorded, with the reason, in{' '}
            <a href="/corrections.json" className={styles.orangeLink}>
              corrections.json
            </a>
            . Changes made before then are not in the log. The full day-by-day data, with each
            day&apos;s evidence, is in{' '}
            <a href="/golf-days.csv" className={styles.orangeLink}>
              golf-days.csv
            </a>
            .
          </p>
          {mergedLabels > 0 && (
            <p className={styles.textBlock}>
              On December 6, 2026 we merged two labels for the same course: {mergedLabels} days
              labelled &ldquo;Mar-a-Lago&rdquo; are now &ldquo;West Palm Beach, FL&rdquo;, the
              location of Trump International Golf Club, where the calendar logs him on those days.
              Mar-a-Lago itself has no golf course.
            </p>
          )}
          {corrections.length > 0 && (
            <div className={styles.tableContainer}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Change</th>
                    <th>Reason</th>
                    <th>Changed on</th>
                  </tr>
                </thead>
                <tbody>
                  {corrections.map((c, i) => (
                    <tr key={`${c.changed}-${c.date}-${c.action}-${i}`}>
                      <td>{formatShortDate(c.date)}</td>
                      <td>{describeCorrection(c)}</td>
                      <td>{c.reason}</td>
                      <td>{formatShortDate(c.changed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3 className={styles.sectionSubtitle}>
            What We're NOT
          </h3>
          <ul className={styles.contentList}>
            <li><strong>Not a political organization:</strong> We don't endorse candidates or take political donations</li>
            <li><strong>Not making judgments:</strong> We present data; you draw conclusions</li>
            <li><strong>Not exclusive:</strong> Golf data is just one metric of presidential activity</li>
          </ul>
        </section>

        {/* Project Info Section */}
        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Project Information</h2>
          
          <h3 className={styles.sectionSubtitle}>
            Data Usage
          </h3>
          <p className={styles.textBlock}>
            All data on this site is freely available for journalists, researchers, and the public. We encourage fact-checking,
            verification, and republication of our data with attribution.
          </p>

          <h3 className={styles.sectionSubtitle}>
            Technical Implementation
          </h3>
          <p className={styles.textBlock}>
            This site is built with Next.js and TypeScript, statically generated for fast performance, and hosted for
            maximum uptime. The codebase is optimized for accessibility (WCAG 2.1 compliant) and mobile devices.
          </p>

          <h3 className={styles.sectionSubtitle}>
            Contact & Support
          </h3>
          <ul className={styles.contentList}>
            <li>
              Email:{' '}
              <a href="mailto:mail@istrumpgolfing.today" className={styles.orangeLink}>
                mail@istrumpgolfing.today
              </a>
            </li>
            <li>
              Bluesky:{' '}
              <a href="https://bsky.app/profile/istrumpgolfing.today" target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
                @istrumpgolfing.today
              </a>
            </li>
            <li>
              Twitter:{' '}
              <a href="https://twitter.com/istrumpgolfing_" target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
                @istrumpgolfing_
              </a>
            </li>
          </ul>
        </section>

        <Footer current="about" />
      </main>
    </div>
  );
};

export default About;
