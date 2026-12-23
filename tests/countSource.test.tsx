import { describe, it, expect, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import SEO from '../components/SEO';
import ShareButtons from '../components/home/ShareButtons';
import StatsGrid from '../components/home/StatsGrid';
import { getStatusData } from '../data/status';
import { buildHomeJsonLd } from '../lib/jsonLd/home';
import About, { getStaticProps as getAboutProps } from '../pages/about';
import { getVisitsBreakdown } from '../utils/statsCalculator';
import { CALENDAR_URL } from '../utils/sync';
import { GolfLocation, type Events } from '../types';
import { DORAL, evidence } from './helpers';

// next/head renders nothing outside a Next.js document: render its children
// in place, so the pages' meta tags appear in the markup.
vi.mock('next/head', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));

// Some counted days were added by hand from a news report, photo, video or
// post and link to it instead of the calendar. A Doral day counts only on
// such a report: the calendar alone never makes a Doral day a golf day
// (utils/calendar.ts isGolfVenue). So the count's source line names them.

const card = (independentDays: number): string =>
  renderToStaticMarkup(
    <StatsGrid
      daysGolfed={160}
      clubVisitsWithoutGolf={23}
      daysSinceStart={686}
      percentage="23.3"
      totalCost={140_000_000}
      costLow={100_000_000}
      costHigh={200_000_000}
      locationBreakdown={[]}
      cumulativeSeries={[]}
      recentGolfCount={0}
      obamaPct="11.4"
      independentDays={independentDays}
      onOpenDays={() => {}}
      onOpenPercentage={() => {}}
      onOpenCost={() => {}}
    />
  );

const schemaDescription = (type: 'WebSite' | 'Dataset', independentDays: number): string => {
  const schemas = buildHomeJsonLd({
    isGolfingToday: false,
    daysGolfed: 160,
    daysSinceStart: 686,
    percentage: '23.3',
    formattedTotalCost: '140 million',
    locationBreakdown: [],
    independentDays,
  }) as Array<{ '@type': string; description?: string }>;
  return schemas.find((s) => s['@type'] === type)?.description ?? '';
};

const datasetDescription = (independentDays: number): string => schemaDescription('Dataset', independentDays);

const decode = (html: string): string =>
  html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/** The description, og:description and twitter:description in the markup. */
const metaDescriptions = (html: string): string[] =>
  Array.from(html.matchAll(/<meta (?:name|property)="(?:og:|twitter:)?description" content="([^"]*)"/g), (m) =>
    decode(m[1])
  );

/** The title the home page's Reddit button submits. */
const redditTitle = (): string => {
  const html = renderToStaticMarkup(<ShareButtons percentage="23.3" daysGolfed={160} totalCost={140_000_000} />);
  const href = html.match(/href="(https:\/\/www\.reddit\.com\/submit[^"]*)"/)?.[1];
  if (!href) throw new Error('no Reddit link');
  return new URL(decode(href)).searchParams.get('title') ?? '';
};

describe('the sources of the golf-day count', () => {
  it('counts the counted days that link to an independent report', () => {
    const events: Events = {
      '2025-02-01': { location: GolfLocation.WEST_PALM, url: CALENDAR_URL, type: 'golf', evidence: evidence('daytime') },
      // At Doral, on the White House schedule only; counted on the news link.
      '2025-02-19': {
        location: GolfLocation.DORAL_FL,
        url: 'https://www.washingtonpost.com/opinions/2025/02/20/trump-second-term-golfing-resorts/',
        type: 'golf',
        evidence: evidence('daytime', { venue: DORAL, pool: false, scheduleTimes: true }),
      },
      // An evening at a club: listed, not counted.
      '2025-02-05': {
        location: GolfLocation.WASHINGTON_DC,
        url: CALENDAR_URL,
        type: 'golf',
        evidence: evidence('evening', { arrival: '19:00', departure: '21:00', hours: 2 }),
      },
      // Not a golf event type.
      '2025-02-10': { location: GolfLocation.BEDMINSTER, url: 'https://apnews.com/article/example', type: 'arrival' },
    };
    expect(getVisitsBreakdown(events)).toMatchObject({ total: 2, notCounted: 1, independent: 1 });
  });

  it('names independent reports under the count on the home card when a counted day rests on one', () => {
    expect(card(22)).toContain(
      'Sources: Factbase calendar (press pool and White House schedule) and independent reports (22 days)<'
    );
    expect(card(1)).toContain('and independent reports (1 day)<');
    expect(card(0)).toContain('Source: Factbase calendar (press pool and White House schedule)<');
    expect(card(0)).not.toContain('independent');
  });

  it('names them in the Dataset description too', () => {
    expect(datasetDescription(22)).toContain(
      'from the public presidential schedule and, for 22 days, from independent reports (news reports, photos, videos or posts). As of today,'
    );
    expect(datasetDescription(1)).toContain('and, for 1 day, from independent reports');
    expect(datasetDescription(0)).toContain('from the public presidential schedule. As of today,');
    expect(datasetDescription(0)).not.toContain('independent');
  });
});

// The lines that describe the whole site give no count, so they name
// independent reports without one. The WebSite description, built with the
// count, names them only when there are some; the About description, the
// Reddit share title and the default description always do, which holds while
// the data has such days: the sync never changes a day added by hand
// (utils/sync.ts).
describe('the sources the rest of the site names', () => {
  it('has counted days that rest on an independent report', () => {
    expect(getVisitsBreakdown(getStatusData().events).independent).toBeGreaterThan(0);
  });

  it('names independent reports in the WebSite description when a counted day rests on one', () => {
    expect(schemaDescription('WebSite', 22)).toBe(
      "Tracks the days Donald Trump spends at his golf clubs, from the president's public schedule and independent reports, with estimated taxpayer costs."
    );
    expect(schemaDescription('WebSite', 0)).toBe(
      "Tracks the days Donald Trump spends at his golf clubs, from the president's public schedule, with estimated taxpayer costs."
    );
  });

  it('names them in the About description', async () => {
    const result = await getAboutProps({});
    if (!('props' in result)) throw new Error('About has no props');
    const descriptions = metaDescriptions(renderToStaticMarkup(<About {...result.props} />));
    expect(descriptions).toHaveLength(3);
    for (const d of descriptions) {
      expect(d).toContain("How we track Trump's golf-club days from the public presidential schedule and independent reports,");
    }
  });

  it('names them in the Reddit share title', () => {
    expect(redditTitle()).toBe(
      "Is Trump Golfing Today? His golf-club days, from the president's public schedule and independent reports"
    );
  });

  it('names them in the description a page gets by default', () => {
    const descriptions = metaDescriptions(renderToStaticMarkup(<SEO title="Test" />));
    expect(descriptions).toHaveLength(3);
    for (const d of descriptions) {
      expect(d).toBe(
        "Is Trump golfing today? His golf-club days this term, from the president's public schedule and independent reports, with an estimate of the taxpayer cost."
      );
    }
  });
});
