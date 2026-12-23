// lib/jsonLd/home.ts
// Schema.org JSON-LD payloads for the home page. Returns plain objects so
// callers can render them through <JsonLd schemas={...}>.

interface HomeSchemaInput {
  isGolfingToday: boolean;
  /** Today's course when it is not a Trump property (utils/evidence.ts nonTrumpCourse). */
  todayCourse?: string | null;
  daysGolfed: number;
  daysSinceStart: number;
  percentage: string;
  formattedTotalCost: string;
  /** Counted golf days by location label, most first. */
  locationBreakdown: Array<{ location: string; count: number }>;
  /** Counted days added by hand from an independent report (VisitsBreakdown.independent). */
  independentDays: number;
}

// Club names for the location labels, for the "where" answer.
const CLUB_NAMES: Record<string, string> = {
  'West Palm Beach, FL': 'Trump International Golf Club in West Palm Beach, Florida, near Mar-a-Lago',
  'Mar-a-Lago': 'Trump International Golf Club in West Palm Beach, Florida, near Mar-a-Lago',
  'Washington, DC': 'Trump National Golf Club Washington, D.C., in Sterling, Virginia',
  'Bedminster, NJ': 'Trump National Golf Club in Bedminster, New Jersey',
  'Jupiter, FL': 'Trump National Golf Club in Jupiter, Florida',
  'Doral, FL': 'Trump National Doral in Miami, Florida',
};

const whereAnswer = (breakdown: HomeSchemaInput['locationBreakdown']): string => {
  const top = breakdown.slice(0, 3).map(({ location, count }) => `${CLUB_NAMES[location] ?? location} (${count} days)`);
  if (top.length === 0) return 'At his own golf clubs.';
  return `At his own clubs. The most frequent this term: ${top.join('; ')}.`;
};

export const buildHomeJsonLd = ({
  isGolfingToday,
  todayCourse = null,
  daysGolfed,
  daysSinceStart,
  percentage,
  formattedTotalCost,
  locationBreakdown,
  independentDays,
}: HomeSchemaInput): object[] => [
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Is Trump Golfing Today?',
    alternateName: ['Trump Golf Tracker', 'Is Trump Golfing', 'Trump Golf Count', 'Trump Golf Today'],
    url: 'https://istrumpgolfing.today',
    description: `Tracks the days Donald Trump spends at his golf clubs, from the president's public schedule${independentDays > 0 ? ' and independent reports' : ''}, with estimated taxpayer costs.`,
    potentialAction: {
      '@type': 'SearchAction',
      target: 'https://istrumpgolfing.today/?q={search_term_string}',
      'query-input': 'required name=search_term_string',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Is Trump Golfing Today?',
      url: 'https://istrumpgolfing.today',
      logo: {
        '@type': 'ImageObject',
        url: 'https://istrumpgolfing.today/files/fav/favicon-512.png',
        width: 512,
        height: 512,
      },
      sameAs: [
        'https://bsky.app/profile/istrumpgolfing.today',
        'https://x.com/istrumpgolfing_',
      ],
    },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: 'Trump Presidential Golf Tracker',
    description: `Tracks Donald Trump's golf-club days during his presidency from the public presidential schedule${independentDays > 0 ? ` and, for ${independentDays} day${independentDays === 1 ? '' : 's'}, from independent reports (news reports, photos, videos or posts)` : ''}. As of today, Trump has been at one of his golf clubs during the day on ${daysGolfed} of ${daysSinceStart} days in office; the taxpayer cost of the trips is estimated at about $${formattedTotalCost}.`,
    url: 'https://istrumpgolfing.today',
    creator: {
      '@type': 'Organization',
      name: 'Is Trump Golfing Today?',
      url: 'https://istrumpgolfing.today',
      sameAs: [
        'https://bsky.app/profile/istrumpgolfing.today',
        'https://x.com/istrumpgolfing_',
      ],
    },
    variableMeasured: ['Golf-club days', 'Evidence tier', 'Estimated taxpayer cost', 'Location'],
    temporalCoverage: '2025-01-20/..',
    license: 'https://creativecommons.org/licenses/by/4.0/',
  },
  {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Is Trump Golfing Today?',
        item: 'https://istrumpgolfing.today',
      },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'Is Trump golfing today?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: `${isGolfingToday ? `Yes: Trump has been at ${todayCourse ? `a golf course (${todayCourse})` : 'one of his golf clubs'} today.` : 'No: Trump has no golf day logged today.'} Since taking office on January 20, 2025, he has been at one of his golf clubs during the day on ${daysGolfed} of ${daysSinceStart} days in office (${percentage}%). The count records presence at a club, not confirmed rounds. Trump National Doral, a resort that mostly hosts events, counts only when an independent source reports golf. Visit istrumpgolfing.today for updates through the day.`,
        },
      },
      {
        '@type': 'Question',
        name: "How much do Trump's golf trips cost taxpayers?",
        acceptedAnswer: {
          '@type': 'Answer',
          text: `We estimate about $${formattedTotalCost} so far in his current term, in 2017 dollars, with a range shown on the cost page. The estimate is built per trip from the Government Accountability Office's audit of four 2017 Mar-a-Lago trips (GAO-19-178), which found $13.6 million in costs, about $3.4 million per trip, for Air Force One and other flights, Secret Service and Coast Guard support. It excludes salaries and classified costs.`,
        },
      },
      {
        '@type': 'Question',
        name: 'How many times has Trump golfed as president?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: `In his current term, Donald Trump has been at one of his golf clubs during the day on ${daysGolfed} of ${daysSinceStart} days in office (${percentage}%). Rounds are rarely confirmed, so this counts days at a club. For his first term (2017-2021), HuffPost counted 293 days at golf courses he owns, about 20% of the term.`,
        },
      },
      {
        '@type': 'Question',
        name: 'Where does Trump golf most often?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: whereAnswer(locationBreakdown),
        },
      },
      {
        '@type': 'Question',
        name: 'Did Trump promise not to golf as president?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: "Yes. In August 2016, Trump said 'I'm going to be working for you, I'm not going to have time to go play golf.' He also said 'I would rarely leave the White House because there's so much work to be done.' He frequently criticized President Obama for golfing, tweeting in 2014: 'Can you believe that, with all of the problems and difficulties facing the U.S., President Obama spent the day playing golf?'",
        },
      },
    ],
  },
];
