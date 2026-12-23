import { describe, it, expect, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Hero from '../components/home/Hero';
import StatPopupBody from '../components/home/StatPopupBody';
import Home from '../pages/index';
import Comparison from '../pages/comparison';
import { buildHomeJsonLd } from '../lib/jsonLd/home';
import { deriveGolfDays, type CalendarRow, type EtMoment } from '../utils/calendar';
import { isCountedGolfDay, isUncountedClubDay, nonTrumpCourse } from '../utils/evidence';
import { getVisitsBreakdown, type VisitsBreakdown } from '../utils/statsCalculator';
import { CALENDAR_URL } from '../utils/sync';
import { GolfLocation, type EventData, type Events } from '../types';
import { BEDMINSTER, DC_CLUB, DORAL, EAST_POTOMAC, LATER, evidence, row, visit } from './helpers';

// next/head renders nothing outside a Next.js document: render its children
// in place, so the home page's <title> and meta tags appear in the markup.
vi.mock('next/head', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));

// 2026-06-28: the pool logged him at East Potomac Golf Links, a public
// course, from 9:04 AM; he reached his Virginia club only at 11:41 AM.
const rows = [
  row('2026-06-28', '09:04:00', `The President stops at ${EAST_POTOMAC} with Doug Burgum`, EAST_POTOMAC),
  row('2026-06-28', '10:56:00', `The President departs ${EAST_POTOMAC} en route to ${DC_CLUB}, with additional stops`, EAST_POTOMAC),
  ...visit('2026-06-28', DC_CLUB, '11:41:00', '13:19:00'),
];

const dayFrom = (calendar: CalendarRow[], now: EtMoment): EventData | undefined => {
  const day = deriveGolfDays(calendar, now).get(now.date);
  return day?.location ? { location: day.location, url: CALENDAR_URL, type: 'golf', evidence: day.evidence } : undefined;
};

const dayAt = (time: string): EventData | undefined => dayFrom(rows, { date: '2026-06-28', time });

const heroAt = (todayCourse: string | null): string =>
  renderToStaticMarkup(
    <Hero
      isGolfingToday
      todayCourse={todayCourse}
      eveningVisitLocation={null}
      hasMounted={false}
      daysGolfed={123}
      daysSinceStart={525}
      daysSinceLastGolf={0}
      lastGolfLocation={null}
    />
  );

const todayAnswer = (todayCourse: string | null, isGolfingToday = true): string => {
  const schemas = buildHomeJsonLd({
    isGolfingToday,
    todayCourse,
    daysGolfed: 123,
    daysSinceStart: 525,
    percentage: '23.4',
    formattedTotalCost: '100 million',
    locationBreakdown: [],
    independentDays: 0,
  }) as Array<{ '@type': string; mainEntity?: Array<{ name: string; acceptedAnswer: { text: string } }> }>;
  const faq = schemas.find((s) => s['@type'] === 'FAQPage');
  return faq?.mainEntity?.find((q) => q.name === 'Is Trump golfing today?')?.acceptedAnswer.text ?? '';
};

describe('the yes copy on a day at a course that is not his', () => {
  it('finds the public course while it is the only venue logged, and his club once he reaches it', () => {
    expect(nonTrumpCourse(dayAt('09:30:00'))).toBe(EAST_POTOMAC);
    expect(nonTrumpCourse(dayAt('12:00:00'))).toBeNull();
    expect(nonTrumpCourse(undefined)).toBeNull();
  });

  it('does not call the course a Trump golf club in the hero', () => {
    const html = heroAt(EAST_POTOMAC);
    expect(html).not.toContain('Trump golf club</strong> today');
    expect(html).toContain(EAST_POTOMAC);
    expect(heroAt(null)).toContain('a Trump golf club</strong> today');
  });

  it('does not tell search engines he has been at one of his golf clubs', () => {
    expect(todayAnswer(EAST_POTOMAC)).not.toContain('one of his golf clubs today');
    expect(todayAnswer(EAST_POTOMAC)).toContain(`Yes: Trump has been at a golf course (${EAST_POTOMAC}) today.`);
    expect(todayAnswer(null)).toContain('Yes: Trump has been at one of his golf clubs today.');
  });
});

// 2026-09-04 to 09-06: he arrived at Bedminster at 6:29 PM and stayed; on
// the 5th and 6th the only rows there are press-office lids. The 6th is a
// "stay" day: at a club, with no golf logged.
const bedminster = [
  row('2026-09-04', '18:29:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
  row('2026-09-05', '11:29:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
  row('2026-09-06', '11:49:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
];

const decode = (text: string): string =>
  text.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/** The home page's server HTML, built on `date` with `events` logged. */
const homeMarkup = (date: string, events: Events): string =>
  renderToStaticMarkup(
    <Home
      events={events}
      termStart={{ year: 2025, month: 1, day: 20 }}
      daysGolfed={123}
      clubDaysNotCounted={0}
      totalCost={100_000_000}
      costLow={80_000_000}
      costHigh={120_000_000}
      daysSinceStart={525}
      buildTodayIso={date}
      percentage="23.4"
      lastGolfDate={null}
      lastGolfLocation={null}
      locationBreakdown={[]}
      costBreakdown={[]}
      cumulativeSeries={[]}
      recentGolfCount={0}
      visitsBreakdown={getVisitsBreakdown(events)}
    />
  );

/** The home page's title and descriptions, built on `now.date` with `today` logged. */
const headOn = (now: EtMoment, today: EventData | undefined) => {
  const html = homeMarkup(now.date, today ? { [now.date]: today } : {});
  const find = (re: RegExp): string => decode(html.match(re)?.[1] ?? '');
  return {
    title: find(/<title>([^<]*)<\/title>/),
    ogTitle: find(/<meta property="og:title" content="([^"]*)"/),
    twitterTitle: find(/<meta name="twitter:title" content="([^"]*)"/),
    description: find(/<meta name="description" content="([^"]*)"/),
  };
};

describe('the home page title', () => {
  it('says he has been at one of his golf clubs, not that he is golfing, on a day with no golf logged', () => {
    const now = { date: '2026-09-06', time: '12:00:00' };
    const today = dayFrom(bedminster, now);
    expect(today?.evidence).toMatchObject({ kind: 'stay', golfLogged: false, pool: false });
    const head = headOn(now, today);
    expect(head.description).toMatch(/^Yes, Trump has been at one of his golf clubs today\./);
    expect(head.title).toBe('YES, Trump Has Been at One of His Golf Clubs Today | Live Presidential Golf Tracker');
    expect(head.ogTitle).toBe(head.title);
    expect(head.twitterTitle).toBe(head.title);
  });

  it('names a golf course, not one of his clubs, on a day at a course that is not his', () => {
    const head = headOn({ date: '2026-06-28', time: '09:30:00' }, dayAt('09:30:00'));
    expect(head.description).toMatch(new RegExp(`^Yes, Trump has been at a golf course \\(${EAST_POTOMAC}\\) today\\.`));
    expect(head.title).toBe('YES, Trump Has Been at a Golf Course Today | Live Presidential Golf Tracker');
  });

  it('says no golf day is logged, not that he is not golfing, when the answer is no', () => {
    // An evening arrival at a club resort: at the club, but not a golf day.
    const evening = { date: '2026-09-04', time: '19:00:00' };
    const arrival = dayFrom(bedminster, evening);
    expect(arrival?.evidence?.kind).toBe('arrival');
    for (const head of [headOn(evening, arrival), headOn(evening, undefined)]) {
      expect(head.description).toMatch(/^No, Trump has no golf day logged today\./);
      expect(head.title).toBe('NO, Trump Has No Golf Day Logged Today | Live Presidential Golf Tracker');
      expect(head.ogTitle).toBe(head.title);
      expect(head.twitterTitle).toBe(head.title);
    }
  });
});

// 2026-04-12: the pool logged him at Trump National Doral Miami from 10:04 AM
// (a Fox News interview, then lunch with the DeSantises) until he left at
// 6:30 PM. Doral is not a golf venue (utils/calendar.ts isGolfVenue), so the
// day is not counted and the answer is no. Copy that states the rule must
// give the exception, or it says the day counts.
const doralDay = [
  row('2026-04-12', '10:04:00', 'The President calls in for a live telephone interview with Maria Bartiromo', DORAL),
  row('2026-04-12', '13:00:00', 'The President has lunch with Ron and Casey DeSantis', DORAL),
  row('2026-04-12', '18:30:00', `The President departs ${DORAL} for Miami International Airport`, DORAL),
];

const DORAL_RULE = 'Trump National Doral, a resort that mostly hosts events, counts only when an independent source reports golf.';

const noVisits: VisitsBreakdown = {
  total: 0,
  notCounted: 0,
  byTier: { reported: 0, daytime: 0, stay: 0, short: 0, arrival: 0, evening: 0 },
  strong: 0,
  independent: 0,
  beforeDecember2025: 0,
  sinceDecember2025: 0,
  byLocation: [],
};

/** Visible text of server-rendered HTML. */
const text = (html: string): string =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

describe('the no answer on a day at Doral', () => {
  it('is a no: the calendar logs him at Doral during the day, which makes no golf day', () => {
    expect(deriveGolfDays(doralDay, LATER).has('2026-04-12')).toBe(false);
  });

  it('sits under a note that gives the Doral exception', () => {
    // Next warns, in development only, about the share icons' placeholder.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const html = renderToStaticMarkup(
      <Home
        events={{}}
        termStart={{ year: 2025, month: 1, day: 20 }}
        daysGolfed={110}
        clubDaysNotCounted={13}
        totalCost={110_000_000}
        costLow={90_000_000}
        costHigh={130_000_000}
        daysSinceStart={448}
        buildTodayIso="2026-04-12"
        percentage="24.6"
        lastGolfDate="2026-04-11"
        lastGolfLocation="Washington, DC"
        locationBreakdown={[]}
        costBreakdown={[]}
        cumulativeSeries={[]}
        recentGolfCount={0}
        visitsBreakdown={noVisits}
      />
    );
    warn.mockRestore();
    expect(html).toMatch(/<h1[^>]*>No\.<\/h1>/);
    const note = text(html.match(/<strong>Note:<\/strong>.*?<\/p>/s)?.[0] ?? '');
    expect(note).toContain('A day counts when the president');
    expect(note).toContain(DORAL_RULE);
    // The club visits without golf are tracked beside the golf days: in the
    // note and on the golf-days card, with the days at a club in all.
    expect(note).toContain('are tracked separately as club visits without golf (13 so far)');
    const card = text(html);
    expect(card).toContain('Club visits without golf: 13');
    expect(card).toContain('Days at a club in all: 123 (27.5% of days)');
  });

  it('gives the exception in the "How we count" popup', () => {
    const howWeCount = text(
      renderToStaticMarkup(
        <StatPopupBody
          kind="days"
          costBreakdown={[]}
          visitsBreakdown={noVisits}
          daysGolfed={110}
          totalCost={110_000_000}
          costLow={90_000_000}
          costHigh={130_000_000}
          percentage="24.6"
        />
      )
    );
    expect(howWeCount).toContain('A day counts when the president');
    expect(howWeCount).toContain(DORAL_RULE);
  });

  it('gives the exception in the answer for search engines, yes or no', () => {
    expect(todayAnswer(null, false)).toContain('No: Trump has no golf day logged today.');
    expect(todayAnswer(null, false)).toContain(DORAL_RULE);
    expect(todayAnswer(null)).toContain(DORAL_RULE);
  });

  it('gives the exception on the comparison page', () => {
    const comparison = text(
      renderToStaticMarkup(
        <Comparison
          lastUpdated="2026-04-12T17:00:00.000Z"
          term2Stats={{ daysGolfed: 110, daysInOffice: 448, percentage: '24.6' }}
        />
      )
    );
    const covers = comparison.match(/Donald Trump \(Term 2\):.*?How we count/s)?.[0] ?? '';
    expect(covers).toContain('places him at one of his golf clubs during the day');
    expect(covers).toContain(DORAL_RULE);
  });
});

describe('an afternoon stop at a course that is not his', () => {
  // The pool's words of 2026-06-28, after 3 PM: an evening, not a golf day.
  const afternoon = [
    row('2026-07-12', '16:04:00', `The President stops at ${EAST_POTOMAC} with Doug Burgum`, EAST_POTOMAC),
    row('2026-07-12', '16:56:00', `The President departs ${EAST_POTOMAC} en route to The White House`, EAST_POTOMAC),
  ];
  const eventAt = (time: string): EventData => {
    const day = deriveGolfDays(afternoon, { date: '2026-07-12', time }).get('2026-07-12');
    if (!day?.location) throw new Error('no day');
    return { location: day.location, url: CALENDAR_URL, type: 'golf', evidence: day.evidence };
  };
  // The hero as the home page renders it for `today`.
  const heroFor = (today: EventData): string =>
    renderToStaticMarkup(
      <Hero
        isGolfingToday={isCountedGolfDay(today)}
        todayCourse={nonTrumpCourse(today)}
        eveningVisitLocation={isUncountedClubDay(today) ? today.location : null}
        hasMounted={false}
        daysGolfed={123}
        daysSinceStart={525}
        daysSinceLastGolf={1}
        lastGolfLocation={null}
      />
    );

  it('is not counted, while he is there or after', () => {
    for (const time of ['16:30:00', '23:00:00']) {
      expect(isCountedGolfDay(eventAt(time))).toBe(false);
      expect(isUncountedClubDay(eventAt(time))).toBe(true);
    }
  });

  it('names the course in the hero, not one of his clubs', () => {
    const html = heroFor(eventAt('16:30:00'));
    expect(html).toContain('No.');
    expect(html).toContain(`He arrived at a golf course (${EAST_POTOMAC}) at or after 3 PM local time today`);
    expect(html).not.toContain('one of his golf clubs');
    const club = eventAt('16:30:00');
    club.evidence = { ...club.evidence!, venue: DC_CLUB };
    expect(heroFor(club)).toContain('He arrived at one of his golf clubs (Washington, DC) at or after 3 PM local time today');
  });

  it('names the course on the home page too', () => {
    const html = text(homeMarkup('2026-07-12', { '2026-07-12': eventAt('16:30:00') }));
    expect(html).toContain(`He arrived at a golf course (${EAST_POTOMAC}) at or after 3 PM local time today`);
    expect(html).not.toContain('one of his golf clubs (Washington, DC)');
  });
});

describe('the sources the home page gives for the count', () => {
  // A day added by hand from a news link: at Doral, on the White House
  // schedule only, and counted on the report.
  const events: Events = {
    '2025-02-01': { location: GolfLocation.WEST_PALM, url: CALENDAR_URL, type: 'golf', evidence: evidence('daytime') },
    '2025-02-19': {
      location: GolfLocation.DORAL_FL,
      url: 'https://www.washingtonpost.com/opinions/2025/02/20/trump-second-term-golfing-resorts/',
      type: 'golf',
      evidence: evidence('daytime', { venue: DORAL, pool: false, scheduleTimes: true }),
    },
  };

  it('names the independent reports in the card and the Dataset', () => {
    const html = homeMarkup('2026-12-06', events);
    expect(text(html)).toContain(
      'Sources: Factbase calendar (press pool and White House schedule) and independent reports (1 day)'
    );
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
      (m) => JSON.parse(m[1]) as { '@type': string; description?: string }
    );
    const dataset = schemas.find((schema) => schema['@type'] === 'Dataset');
    expect(dataset?.description).toContain(
      'from the public presidential schedule and, for 1 day, from independent reports (news reports, photos, videos or posts).'
    );
  });
});

describe('the counts in the golf-days popup', () => {
  // The counts of December 6, 2026. Each group is named first and its count
  // given after the name, so the name reads right for any count (not
  // "30 day at a club resort").
  const popup = text(
    renderToStaticMarkup(
      <StatPopupBody
        kind="days"
        costBreakdown={[]}
        visitsBreakdown={{
          ...noVisits,
          total: 160,
          notCounted: 23,
          byTier: { reported: 31, daytime: 95, stay: 30, short: 4, arrival: 16, evening: 7 },
          strong: 126,
          byLocation: [
            {
              location: 'Bedminster, NJ',
              total: 29,
              byTier: { reported: 2, daytime: 0, stay: 27, short: 0, arrival: 0, evening: 0 },
            },
          ],
        }}
        daysGolfed={160}
        totalCost={140_000_000}
        costLow={95_000_000}
        costHigh={180_000_000}
        percentage="23.3"
      />
    )
  );

  it('names each group of counted days, then gives its count', () => {
    for (const shown of [
      'Golf reported: 31',
      'Daytime visit logged: 95',
      'Day at a club resort: 30',
      'Short or partly logged visit: 4',
    ]) {
      expect(popup).toContain(shown);
    }
    expect(popup).not.toMatch(
      /\d+ (?:golf reported|daytime visit logged|day at a club resort|short or partly logged visit)/
    );
    expect(popup).toContain(
      'Club visits without golf: 23. Evening events: 7. Evening arrivals at a club resort: 16.'
    );
    // Tracked beside the golf days, never added to them.
    expect(popup).toContain('not counted as golf days; with them, days at a club in all: 183.');
  });

  it('does the same under each location', () => {
    expect(popup).toContain('Golf reported or daytime visit logged: 2');
    expect(popup).toContain('Other: 27');
  });
});
