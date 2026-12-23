// data/presidentialStats.ts
// Rows for the comparison page and the home comparisons. The live Term-2 row
// is added by the pages from build-time stats.
//
// The counts come from different trackers and do not all measure the same
// thing: Trump's are days at his golf clubs, Obama's and George W. Bush's are
// rounds of golf counted by reporters. Each row says what it counts and links
// its source, and every page that shows a row says which kind it is.
// Percentages are derived at render time so the comparison page, the home
// popup and the home cards never drift apart.
//
// Rows are left out when no source could be found for them. Earlier versions
// listed Bill Clinton at 24 golf days and Joe Biden at 20; neither figure
// could be traced (see the corrections note on the comparison page).

import type { Source } from './costModel';
import { HUFFPOST_MARCH_2026 } from './costBreakdownData';

/** A full four-year term, January 20 to January 20: 1,461 days (one leap day). */
const ONE_TERM_DAYS = 1461;
/** Two full terms: 2,922 days (two leap days). */
const TWO_TERMS_DAYS = 2922;

/** What a golf count counts: days at a golf club, or rounds played. */
export type GolfMeasure = 'days' | 'rounds';

export interface GolfRow {
  /** Full label as shown in the comparison table, e.g. "Donald Trump (Term 1)". */
  president: string;
  /** Compact label for the home popup and strip, e.g. "Trump (Term 1)". */
  popupLabel: string;
  /** The count as published. */
  count: number;
  measure: GolfMeasure;
  /** What the count covers, shown under the comparison table. */
  definition: string;
  daysInOffice: number;
  source: Source;
}

export const golfPercentage = (
  row: { count: number; daysInOffice: number },
  decimals = 1
): string => ((row.count / row.daysInOffice) * 100).toFixed(decimals);

/** "293 days" or "333 rounds". */
export const formatGolfCount = (row: { count: number; measure: GolfMeasure }): string =>
  `${row.count.toLocaleString('en-US')} ${row.measure}`;

// Earlier presidents' golf, excluding the live Trump Term-2 row, which the
// pages add from build-time stats.
export const HISTORICAL_GOLF_ROWS: GolfRow[] = [
  {
    president: 'Donald Trump (Term 1)',
    popupLabel: 'Trump (Term 1)',
    count: 293,
    measure: 'days',
    definition: 'Days at a golf course he owns, by HuffPost’s count.',
    daysInOffice: ONE_TERM_DAYS,
    source: { ...HUFFPOST_MARCH_2026, label: 'HuffPost, March 2026' },
  },
  {
    president: 'Barack Obama (two terms)',
    popupLabel: 'Obama (8 years)',
    count: 333,
    measure: 'rounds',
    definition: 'Rounds of golf, by the count kept by CBS News reporter Mark Knoller.',
    daysInOffice: TWO_TERMS_DAYS,
    source: {
      label: 'Golf Channel',
      url: 'https://www.golfchannel.com/news/article-golf-central-blog-obamas-final-tally-333-rounds-golf-potus',
    },
  },
  {
    president: 'George W. Bush (two terms)',
    popupLabel: 'Bush (8 years)',
    count: 24,
    measure: 'rounds',
    definition: 'Rounds of golf, the last on October 13, 2003, by CBS News’ count.',
    daysInOffice: TWO_TERMS_DAYS,
    source: {
      label: 'CBS News',
      url: 'https://www.cbsnews.com/news/george-w-bush-obama-doesnt-deserve-criticism-for-golf-outings',
    },
  },
];

/**
 * The row whose popup label starts with `prefix` ("Trump", "Obama", "Bush").
 * Pages quote these rows by name, so a missing row fails the build rather
 * than showing a stale fallback.
 */
export const golfRowFor = (prefix: string): GolfRow => {
  const row = HISTORICAL_GOLF_ROWS.find((r) => r.popupLabel.startsWith(prefix));
  if (!row) throw new Error(`data/presidentialStats.ts: no golf row for "${prefix}"`);
  return row;
};

const OBAMA_ROW = golfRowFor('Obama');
/** Obama's rounds of golf as a share of his days in office, for the home page and share text. */
export const OBAMA_GOLF_PCT = golfPercentage(OBAMA_ROW, 1);
/** Obama's rounds of golf over his two terms. */
export const OBAMA_ROUNDS = OBAMA_ROW.count;

/** "Obama", "Obama and Bush", "Obama, Bush and Carter". */
const listNames = (names: string[]): string =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** Short surname for a row: "Obama (8 years)" → "Obama". */
export const surname = (row: GolfRow): string => row.popupLabel.split(' ')[0];

/**
 * "Trump: days at his golf clubs. Obama and Bush: rounds of golf." For notes
 * beside any chart that sets these rows side by side. Every row counted in
 * days is Trump's (checked in tests/dataIntegrity.test.ts).
 */
export const MEASURE_NOTE = `Trump: days at his golf clubs. ${listNames([
  ...new Set(HISTORICAL_GOLF_ROWS.filter((r) => r.measure === 'rounds').map(surname)),
])}: rounds of golf.`;

/** Days Trump spent at a Trump property, golf clubs and hotels, in his first term. */
export const TRUMP_PROPERTY_DAYS = {
  days: 428,
  source: {
    label: 'CNN, April 2021, citing the Washington Post',
    url: 'https://edition.cnn.com/2021/04/05/politics/donald-trump-fundraising-2020-campaign/index.html',
  } as Source,
};

/** Trump on golf, at a campaign rally in Virginia, August 2016. */
export const TRUMP_GOLF_PROMISE = {
  text: 'I’m going to be working for you, I’m not going to have time to go play golf.',
  when: 'August 2016',
  source: {
    label: 'Politico',
    url: 'https://www.politico.com/story/2017/02/trump-obama-golf-235217',
  } as Source,
};

/** George W. Bush on giving up golf, interview with Politico and Yahoo News. */
export const BUSH_GOLF_QUOTE = {
  text: 'I don’t want some mom whose son may have recently died to see the Commander-in-Chief playing golf.',
  when: 'May 13, 2008',
  source: {
    label: 'American Presidency Project',
    url: 'https://www.presidency.ucsb.edu/documents/interview-with-correspondents-from-the-newspaper-politico-and-yahoo-news',
  } as Source,
};

export interface VacationRow {
  president: string;
  /** Days away, whole or part, as the sources counted them. */
  days: number;
  yearsInOffice: number;
  /** Where the days were spent, as the sources break them down. */
  where: string;
  sources: Source[];
}

export const daysAwayPerYear = (row: VacationRow): number => Math.round(row.days / row.yearsInOffice);

// Days on vacation or at Camp David, counting any day spent there in whole or
// in part. Most of these are Mark Knoller's counts for CBS News. Trump's first
// term is left out: we found no count of his days away made the same way.
export const VACATION_ROWS: VacationRow[] = [
  {
    president: 'George W. Bush',
    days: 1020,
    yearsInOffice: 8,
    where: 'His Crawford, Texas, ranch (490), Camp David (487) and Kennebunkport, Maine (43)',
    sources: [
      { label: 'CBS News', url: 'https://www.cbsnews.com/news/487-days-at-camp-david-for-bush' },
      {
        label: 'Tampa Bay Times',
        url: 'https://www.tampabay.com/news/politics/national/a-fifth-of-trumps-first-100-days-were-in-florida-but-its-not-all-vacation/2321871/',
      },
    ],
  },
  {
    president: 'Ronald Reagan',
    days: 866,
    yearsInOffice: 8,
    where: 'His California ranch (349) and Camp David (517)',
    sources: [
      {
        label: 'CBS News',
        url: 'https://www.cbsnews.com/news/reporters-notebook-when-presidents-go-on-vacation-controversy-follows/',
      },
    ],
  },
  {
    president: 'George H.W. Bush',
    days: 543,
    yearsInOffice: 4,
    where: 'Kennebunkport, Maine (153) and Camp David (390)',
    sources: [{ label: 'Fox News, 2005', url: 'https://www.foxnews.com/story/bushed-its-time-for-vacation.print' }],
  },
  {
    president: 'Bill Clinton',
    days: 345,
    yearsInOffice: 8,
    where: 'Camp David (171) and other vacations (174)',
    sources: [
      {
        label: 'GOBankingRates, citing Mark Knoller',
        url: 'https://www.gobankingrates.com/saving-money/travel/vacation-like-trump-past-presidents/',
      },
    ],
  },
  {
    president: 'Barack Obama',
    days: 328,
    yearsInOffice: 8,
    where: '29 vacation trips (235) and Camp David (93)',
    sources: [
      {
        label: 'PolitiFact, November 2019',
        url: 'https://www.politifact.com/factchecks/2019/nov/25/facebook-posts/trump-obama-story-vacation-scam-was-fabricated-sat/',
      },
    ],
  },
  {
    president: 'Joe Biden',
    days: 184,
    yearsInOffice: 4,
    where: 'Days in a vacation setting: about 118 whole days and 66 part days',
    sources: [{ label: 'Snopes, February 2025', url: 'https://www.snopes.com/news/2025/02/04/biden-vacation-president/' }],
  },
];

export interface CostFigure {
  president: string;
  amount: string;
  /** Who published it; source.label is the publisher's name. */
  source: Source;
  /** When it was published, e.g. "September 2017". */
  published: string;
  /** What the figure covers, as one or two sentences. */
  scope: string;
}

// Published cost figures for earlier presidents. They measure different
// things from each other and from this site's estimate, so the comparison
// page describes them rather than setting them side by side in a table.
export const PREDECESSOR_COST_FIGURES: CostFigure[] = [
  {
    president: 'Barack Obama',
    amount: '$105.7 million',
    source: {
      label: 'Judicial Watch',
      url: 'https://www.judicialwatch.org/judicial-watch-obama-travel-cost-now-105662975-27/',
    },
    published: 'September 2017',
    scope:
      'Covers travel by Obama and his family in the Secret Service and Air Force records Judicial Watch had obtained: vacations, political trips and family members’ trips. The records are incomplete.',
  },
  {
    president: 'George W. Bush',
    amount: 'About $20 million',
    source: {
      label: 'Media Matters',
      url: 'https://www.mediamatters.org/blog/2010/08/05/tantaros-thinks-obama-should-model-bushs-vacati/168835',
    },
    published: 'August 2010',
    scope: 'Covers only Air Force One flights to his Crawford ranch, at the plane’s 2004 cost per hour.',
  },
];

/** Bill Clinton on how often he played, Golf Digest, 2000 (why his row was dropped). */
export const CLINTON_GOLF_DIGEST: Source = {
  label: 'Golf Digest',
  url: 'https://www.golfdigest.com/story/friedman-clinton0011',
};

/** Wikipedia's table of presidential vacations (Trump's 378 days, basis unknown). */
export const WIKIPEDIA_VACATIONS: Source = {
  label: 'Wikipedia',
  url: 'https://en.wikipedia.org/wiki/United_States_presidential_vacations',
};
