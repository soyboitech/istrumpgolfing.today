// data/costBreakdownData.ts
//
// Figures shown on the cost page besides the site's own estimate: GAO's
// breakdown of the 2017 Mar-a-Lago trips, other published estimates, and
// reported payments to Trump's businesses. Every row cites its source and
// when it was published. None of them feeds the estimate (data/costModel.ts
// holds the rates that do).

import { GAO_FLORIDA, type Source } from './costModel';

export interface CostItem {
  label: string;
  amount: number;
}

/** How GAO-19-178 splits the cost of the four 2017 Mar-a-Lago trips. */
export const GAO_FLORIDA_ITEMS: CostItem[] = [
  { label: 'Defense: Air Force One and the cargo and support aircraft', amount: GAO_FLORIDA.defenseAircraft },
  { label: 'Defense: travel, lodging and meals', amount: GAO_FLORIDA.defenseTravel },
  { label: 'Coast Guard', amount: GAO_FLORIDA.coastGuard },
  { label: 'Secret Service', amount: GAO_FLORIDA.secretService },
  { label: 'Other Homeland Security components and other agencies', amount: GAO_FLORIDA.other },
];

/** HuffPost's first-term tally of Trump's golf travel ($151.5 million). */
export const HUFFPOST_FIRST_TERM: Source = {
  label: 'HuffPost',
  url: 'https://www.huffpost.com/entry/trump-151-million-golf_n_5fe3bc61c5b6e1ce83383074',
};

/** HuffPost's March 2026 tally: at least $101.2 million this term, and 293 first-term days at his own courses. */
export const HUFFPOST_MARCH_2026: Source = {
  label: 'HuffPost',
  url: 'https://www.huffpost.com/entry/trump-golf-100-million_n_69c6e1dde4b041837420f5ad',
};

/** CREW's count of Secret Service spending at Trump properties (at least $1.75 million). */
export const CREW_FIRST_TERM: Source = {
  label: 'CREW',
  url: 'https://www.citizensforethics.org/reports-investigations/crew-investigations/the-secret-service-spent-nearly-2-million-at-trump-properties/',
};

export interface CitedFigure {
  label: string;
  /** As published, e.g. "$151.5 million". */
  amount: string;
  /** Period or trips the figure covers. */
  covers: string;
  /** When it was published, as shown on the page ("March 2025"). */
  published: string;
  source: Source;
  note?: string;
}

/** Other people's estimates of the cost of Trump's golf travel. */
export const EXTERNAL_ESTIMATES: CitedFigure[] = [
  {
    label: 'HuffPost, second term',
    amount: 'At least $101.2 million',
    covers: 'Golf trips from January 2025 to late March 2026',
    published: 'March 2026',
    source: HUFFPOST_MARCH_2026,
    note: '$3.4M per Mar-a-Lago trip, $1.1M per Bedminster trip, $2.7M per Doral trip, $9.7M for Scotland.',
  },
  {
    label: 'HuffPost, Scotland',
    amount: '$9.7 million',
    covers: 'The five-day trip to Turnberry and Aberdeen, July 2025',
    published: 'July 2025',
    source: {
      label: 'HuffPost',
      url: 'https://www.huffpost.com/entry/trump-scotland-golf-vacation_n_688278b0e4b01be72b3e620b',
    },
    note: 'Made before the trip; Air Force One at $273,063 an hour.',
  },
  {
    label: 'HuffPost, first term',
    amount: '$151.5 million',
    covers: 'Golf travel and security, 2017 to 2021',
    published: 'December 2020',
    source: HUFFPOST_FIRST_TERM,
    note: 'Built on GAO’s Mar-a-Lago figures, in 2017 dollars.',
  },
  {
    label: 'Washington Post, first two years',
    amount: 'More than $64 million',
    covers: '19 Mar-a-Lago trips (51 nights), 2017 to early 2019',
    published: 'February 2019',
    source: {
      label: 'Washington Post, via the Seattle Times',
      url: 'https://www.seattletimes.com/nation-world/trumps-travel-to-mar-a-lago-alone-likely-cost-taxpayers-more-than-64-million/',
    },
    note: 'GAO’s $3.4M average applied to every trip, whatever its length.',
  },
];

/** Reported payments from the government to Trump's businesses. */
export const TRUMP_PROPERTY_PAYMENTS: CitedFigure[] = [
  {
    label: 'Secret Service spending at Trump properties, from 2016',
    amount: 'At least $1.75 million',
    covers: 'From his 2016 nomination through his presidency and after, in the records released; CREW puts the likely total near $2 million',
    published: 'May 2022',
    source: CREW_FIRST_TERM,
  },
  {
    label: 'Secret Service spending at Trump properties, second term',
    amount: 'Nearly $100,000',
    covers: 'The first months of 2025, mostly rooms and some rental cars; the records are partial',
    published: 'October 2025',
    source: {
      label: 'CREW',
      url: 'https://www.citizensforethics.org/reports-investigations/crew-investigations/secret-service-has-spent-nearly-100k-at-trump-properties/',
    },
  },
];

/** Sources for the costs the estimate leaves out (cost page). */
export const LEFT_OUT_SOURCES = {
  palmBeach: {
    label: 'CBS12, 2025',
    url: 'https://cbs12.com/news/local/protecting-the-president-costs-pbso-240k-a-day-when-hes-in-palm-beach-county',
  },
  scotland: {
    label: 'Scottish Government, October 2025',
    url: 'https://www.gov.scot/publications/visits-of-the-us-president-and-vice-president-costs/',
  },
  ireland: {
    label: 'Irish Times, October 2026',
    url: 'https://www.irishtimes.com/politics/oireachtas/2026/10/08/donald-trumps-visit-forecast-to-cost-garda-up-to-30m/',
  },
  bedminsterContracts: {
    label: 'The Independent, June 2025',
    url: 'https://www.aol.com/news/trump-golf-course-set-bill-182126714.html',
  },
} satisfies Record<string, Source>;
