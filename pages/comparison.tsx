/* pages/comparison.tsx */
import type { ReactNode } from 'react';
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
import { daysInOfficeThrough, formatLocalISO, getEasternTimeISO } from '../utils/dateHelpers';
import { countedGolfDays } from '../utils/statsCalculator';
import { runInstant } from '../utils/runClock';
import type { Source } from '../data/costModel';
import { CREW_FIRST_TERM, HUFFPOST_FIRST_TERM } from '../data/costBreakdownData';
import {
  BUSH_GOLF_QUOTE,
  CLINTON_GOLF_DIGEST,
  HISTORICAL_GOLF_ROWS,
  MEASURE_NOTE,
  PREDECESSOR_COST_FIGURES,
  TRUMP_GOLF_PROMISE,
  TRUMP_PROPERTY_DAYS,
  VACATION_ROWS,
  WIKIPEDIA_VACATIONS,
  daysAwayPerYear,
  formatGolfCount,
  golfPercentage,
  golfRowFor,
} from '../data/presidentialStats';

interface TermStats {
  daysGolfed: number;
  daysInOffice: number;
  percentage: string;
}

interface ComparisonProps {
  lastUpdated: string;
  term2Stats: TermStats;
}

export const getStaticProps: GetStaticProps<ComparisonProps> = async () => {
  const { events, termStart } = getStatusData();
  // Days in office through today (Eastern Time), counted as on the home page.
  const now = runInstant();
  const daysInOffice = daysInOfficeThrough(formatLocalISO(termStart), getEasternTimeISO(now));
  const golfDays = countedGolfDays(events).length;

  return {
    props: {
      lastUpdated: now.toISOString(),
      term2Stats: {
        daysGolfed: golfDays,
        daysInOffice: daysInOffice,
        percentage: ((golfDays / daysInOffice) * 100).toFixed(1)
      },
    },
  };
};

const formatNumber = (n: number): string => n.toLocaleString('en-US');

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** "five" for 5; numerals above ten. */
const inWords = (n: number): string => WORDS[n] ?? String(n);

const TRUMP_TERM_1 = golfRowFor('Trump');
const OBAMA = golfRowFor('Obama');
const BUSH = golfRowFor('Bush');

const Cite = ({ source, children }: { source: Source; children?: ReactNode }) => (
  <a href={source.url} target="_blank" rel="noopener noreferrer" className={styles.orangeLink}>
    {children ?? source.label}
  </a>
);

const HUFFPOST_DEC_2020: Source = { ...HUFFPOST_FIRST_TERM, label: 'HuffPost, December 2020' };
const CREW_MAY_2022: Source = { ...CREW_FIRST_TERM, label: 'CREW, May 2022' };

/** Every source on the page, once each, with what it supports. */
const SOURCES = (() => {
  const uses: [Source, string][] = [
    ...HISTORICAL_GOLF_ROWS.map((r): [Source, string] => [r.source, `${r.president}: ${formatGolfCount(r)}`]),
    [TRUMP_PROPERTY_DAYS.source, `Donald Trump (Term 1): ${TRUMP_PROPERTY_DAYS.days} days at a Trump property`],
    [HUFFPOST_DEC_2020, 'Donald Trump (Term 1): $151.5 million for golf travel'],
    [CREW_MAY_2022, 'Secret Service spending at Trump properties'],
    [TRUMP_GOLF_PROMISE.source, `Trump’s remark of ${TRUMP_GOLF_PROMISE.when}`],
    [BUSH_GOLF_QUOTE.source, `George W. Bush’s interview of ${BUSH_GOLF_QUOTE.when}`],
    ...VACATION_ROWS.flatMap((r) =>
      r.sources.map((s): [Source, string] => [s, `${r.president}: ${formatNumber(r.days)} days away`])
    ),
    ...PREDECESSOR_COST_FIGURES.map((f): [Source, string] => [
      { ...f.source, label: `${f.source.label}, ${f.published}` },
      `${f.president}: ${f.amount.toLowerCase()} in travel costs`,
    ]),
    [WIKIPEDIA_VACATIONS, 'Donald Trump (Term 1): 378 days away, not used'],
    [CLINTON_GOLF_DIGEST, 'Bill Clinton on how often he played'],
  ];
  const byUrl = new Map<string, { source: Source; uses: string[] }>();
  for (const [source, use] of uses) {
    const entry = byUrl.get(source.url);
    if (entry) entry.uses.push(use);
    else byUrl.set(source.url, { source, uses: [use] });
  }
  return [...byUrl.values()];
})();

/**
 * Presidential golf and vacation comparison.
 *
 * Each figure names what it counts and links its source; the rows live in
 * data/presidentialStats.ts.
 */
const Comparison: React.FC<ComparisonProps> = ({ lastUpdated, term2Stats }) => {
  const schemas = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: 'Presidential Golf and Vacation Day Comparison',
      description:
        'Golf and vacation counts for recent U.S. presidents, with what each count measures and where it comes from.',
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
      datePublished: '2025-11-09',
      dateModified: lastUpdated,
      mainEntityOfPage: 'https://istrumpgolfing.today/comparison/',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://istrumpgolfing.today' },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Presidential Comparison',
          item: 'https://istrumpgolfing.today/comparison/',
        },
      ],
    },
  ];

  return (
    <div className={layout.container}>
      <SEO
        title="Trump Golf vs Other Presidents - Presidential Vacation Comparison"
        description="How Trump's days at his golf clubs compare with Obama's and George W. Bush's rounds of golf, and recent presidents' days away, with what each count measures and its source."
        path="/comparison/"
      />

      <JsonLd schemas={schemas} />

      <LiveTrackerBar />
      <Navbar />

      <main className={layout.main}>
        <h1 className={layout.pageTitle}>Presidential Golf & Vacation Comparison</h1>

        <section className={styles.sectionCard}>
          <p className={styles.textBlock}>
            Presidential time off has been argued over for decades. This page sets Trump&apos;s golf
            beside that of earlier presidents, using counts kept by reporters and fact-checkers. The
            counts do not all measure the same thing, so each one says what it counts and links to its
            source.
          </p>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Golf by President</h2>
          <div className={styles.tableContainer}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>President</th>
                  <th>Golf</th>
                  <th>Days in office</th>
                  <th>Share of days</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                <tr className={styles.liveDataRow}>
                  <td><strong>Donald Trump (Term 2)</strong> <span className={styles.liveBadge}>Live</span></td>
                  <td className={styles.numberCell}><strong>{formatNumber(term2Stats.daysGolfed)} days</strong></td>
                  <td className={styles.numberCell}><strong>{formatNumber(term2Stats.daysInOffice)}</strong></td>
                  <td className={styles.numberCell}><strong>{term2Stats.percentage}%</strong></td>
                  <td className={styles.cellNote}>
                    <Link href="/about/#counting" className={styles.orangeLink}>This site</Link>
                  </td>
                </tr>
                {HISTORICAL_GOLF_ROWS.map((row) => (
                  <tr key={row.president}>
                    <td>{row.president}</td>
                    <td className={styles.numberCell}>{formatGolfCount(row)}</td>
                    <td className={styles.numberCell}>{formatNumber(row.daysInOffice)}</td>
                    <td className={styles.numberCell}>{golfPercentage(row, 1)}%</td>
                    <td className={styles.cellNote}><Cite source={row.source} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className={styles.sectionSubtitle}>What each count covers</h3>
          <ul className={styles.contentList}>
            <li>
              <strong>Donald Trump (Term 2):</strong> Days the calendar (the press pool&apos;s log or
              the White House schedule) places him at one of his golf clubs during the day, or golf
              was reported. Evening-only visits are not counted. Trump National Doral, a resort that
              mostly hosts events, counts only when an independent source reports golf.{' '}
              <Link href="/about/#counting" className={styles.orangeLink}>How we count</Link>
            </li>
            {HISTORICAL_GOLF_ROWS.map((row) => (
              <li key={row.president}>
                <strong>{row.president}:</strong> {row.definition}
              </li>
            ))}
          </ul>
          <p className={`${styles.textBlock} ${styles.noteText}`}>
            {MEASURE_NOTE} A day at a club is not always a day of golf, so the shares are a rough
            comparison, not an exact one. Days in office are 1,461 for a full term and 2,922 for two;
            the live row counts every day of this term so far, today included.
          </p>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Days Away: Vacations and Camp David</h2>
          <p className={styles.textBlock}>
            Days on vacation or at Camp David, counting any day spent there in whole or in part. Most of
            these are counts kept by CBS News reporter Mark Knoller. Biden&apos;s is Snopes&apos;
            count of days in a vacation setting, which is made differently: Snopes does not treat
            every day at Camp David or at his Wilmington home as a vacation day, so his row is not
            directly comparable with the others.
          </p>
          <div className={styles.tableContainer}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>President</th>
                  <th>Days away</th>
                  <th>Per year</th>
                  <th>Where</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {VACATION_ROWS.map((row) => (
                  <tr key={row.president}>
                    <td>
                      {row.president} ({row.yearsInOffice} years)
                    </td>
                    <td className={styles.numberCell}>{formatNumber(row.days)}</td>
                    <td className={styles.numberCell}>{daysAwayPerYear(row)}</td>
                    <td className={styles.cellNote}>{row.where}</td>
                    <td className={styles.cellNote}>
                      {row.sources.map((s, i) => (
                        <span key={s.url}>
                          {i > 0 && '; '}
                          <Cite source={s} />
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={`${styles.textBlock} ${styles.noteText}`}>
            Trump&apos;s first term is not listed: the only count we found, a{' '}
            <Cite source={WIKIPEDIA_VACATIONS}>Wikipedia table</Cite> giving 378 days, does not say how
            it was made, and we could not trace it. His days at his golf clubs are in the table above.
          </p>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Key Facts</h2>

          <h3 className={styles.sectionSubtitle}>Trump&apos;s First Term</h3>
          <ul className={styles.contentList}>
            <li>
              <strong>At his golf courses on {TRUMP_TERM_1.count} days,</strong> about one day in{' '}
              {inWords(Math.round(TRUMP_TERM_1.daysInOffice / TRUMP_TERM_1.count))}, by{' '}
              <Cite source={TRUMP_TERM_1.source}>HuffPost&apos;s count</Cite>. That counts days at a
              course he owns, not rounds played.
            </li>
            <li>
              <strong>At a Trump property on {TRUMP_PROPERTY_DAYS.days} days,</strong> hotels as well as
              golf clubs, by the Washington Post&apos;s count, as reported by{' '}
              <Cite source={TRUMP_PROPERTY_DAYS.source}>CNN</Cite> in April 2021.
            </li>
            <li>
              <strong>Secret Service spending at Trump properties:</strong> at least $1.75 million from
              2016 on, in the records obtained by <Cite source={CREW_MAY_2022}>CREW</Cite> (May 2022).
            </li>
            <li>
              <strong>Campaign promise:</strong> &ldquo;{TRUMP_GOLF_PROMISE.text}&rdquo; (
              {TRUMP_GOLF_PROMISE.when}, reported by <Cite source={TRUMP_GOLF_PROMISE.source} />)
            </li>
          </ul>

          <h3 className={styles.sectionSubtitle}>Other Presidents</h3>
          <ul className={styles.contentList}>
            <li>
              <strong>George W. Bush</strong> played {BUSH.count} rounds as president, the last on
              October 13, 2003 (<Cite source={BUSH.source} />). In an interview with Politico and Yahoo
              News on {BUSH_GOLF_QUOTE.when}, he said he had given up golf because of the Iraq war:
              &ldquo;{BUSH_GOLF_QUOTE.text}&rdquo; (<Cite source={BUSH_GOLF_QUOTE.source} />)
            </li>
            <li>
              <strong>Barack Obama</strong> played {OBAMA.count} rounds over eight years, about{' '}
              {Math.round(OBAMA.count / 8)} a year, by Mark Knoller&apos;s count (
              <Cite source={OBAMA.source} />).
            </li>
            <li>
              <strong>Reagan and George H.W. Bush</strong> spent most of their days away at
              Reagan&apos;s California ranch, the Bush family home in Kennebunkport, Maine, and Camp
              David.
            </li>
            <li>
              <strong>Working vacations:</strong> presidents keep working while away, so a day away is
              not a day off. The same goes for a day at a golf club.
            </li>
          </ul>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Costs</h2>
          <p className={styles.textBlock}>
            Published cost figures for earlier presidents measure different things, so we do not set
            them side by side or beside our estimate. Here is what each covers.
          </p>
          <ul className={styles.contentList}>
            <li>
              <strong>Donald Trump, first term:</strong> $151.5 million, by{' '}
              <Cite source={HUFFPOST_FIRST_TERM} />, December 2020. Covers travel and security for his
              trips to his golf properties, estimated from GAO&apos;s audit of his 2017 Mar-a-Lago
              trips.
            </li>
            {PREDECESSOR_COST_FIGURES.map((f) => (
              <li key={f.president}>
                <strong>{f.president}:</strong> {f.amount}, by <Cite source={f.source} />, {f.published}.{' '}
                {f.scope}
              </li>
            ))}
          </ul>
          <p className={styles.textBlock}>
            Our estimate for this term&apos;s golf trips, with its method and sources, is on the{' '}
            <Link href="/cost-breakdown/" className={styles.orangeLink}>cost page</Link>.
          </p>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Corrections</h2>
          <p className={styles.textBlock}>
            <strong>December 2026.</strong> This page listed Bill Clinton at 24 golf days in his first
            term and Joe Biden at 20. We could not find a source for either, and both rows are removed.
            Clinton told <Cite source={CLINTON_GOLF_DIGEST} /> in 2000 that he played about three times a
            month, more in summer; we found no full count of Biden&apos;s golf. We also removed a cost
            table that set figures of different scope side by side, a vacation figure for Trump&apos;s
            first term that we could not trace, and a list of sources that did not support the figures
            shown. Each figure now names its source.
          </p>
        </section>

        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>Sources</h2>
          <ul className={styles.contentList}>
            {SOURCES.map(({ source, uses }) => (
              <li key={source.url}>
                <Cite source={source} />: {uses.join('; ')}
              </li>
            ))}
          </ul>
        </section>

        <Footer current="comparison" />
      </main>
    </div>
  );
};

export default Comparison;
