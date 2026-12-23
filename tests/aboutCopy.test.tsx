import { afterEach, describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import About, { getStaticProps } from '../pages/about';
import calendarSummary from '../data/calendar-summary.json';
import { getStatusData } from '../data/status';
import { deriveGolfDays, DRIVE_MINUTES } from '../utils/calendar';
import { getEvidenceWindows } from '../utils/statsCalculator';
import { DC_CLUB, LATER, SCHEDULE, row } from './helpers';

/** The About page as plain text, with the props the build gives it. */
const aboutText = async (): Promise<string> => {
  const result = await getStaticProps({});
  if (!('props' in result)) throw new Error('About has no props');
  return renderToStaticMarkup(<About {...result.props} />)
    .replace(/<[^>]+>/g, '')
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/\s+/g, ' ');
};

/** The "Whether the calendar is complete" item under "What we don't know". */
const completenessItem = (text: string): string => {
  const start = text.indexOf('Whether the calendar is complete.');
  const end = text.indexOf('True taxpayer cost for any single trip.', start);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return text.slice(start, end);
};

describe('the About page on visits the calendar misses', () => {
  it('says a visit the White House schedule lists only as an event is missing', async () => {
    // 2026-10-11: the schedule listed a MAGA Inc. lunch at the Virginia club
    // at 1:30 PM; its travel was never timed and the pool logged nothing, so
    // the day is not counted.
    const rows = [
      row('2026-10-11', null, 'TBD: The President arrives Sterling, Virginia', DC_CLUB, SCHEDULE),
      row('2026-10-11', '13:30:00', 'The President participates in a Maga Inc. Lunch', DC_CLUB, SCHEDULE),
    ];
    expect(deriveGolfDays(rows, LATER).size).toBe(0);

    const item = completenessItem(await aboutText());
    // Not "a visit that neither the press pool nor the White House schedule
    // logged": that lunch was on the schedule.
    expect(item).not.toContain('White House schedule logged');
    expect(item).toContain('the White House schedule gives no time for his arrival, departure or golf there');
    expect(item).toContain('such as a lunch, is not enough on its own');
    expect(item).toContain('if Factbase has not entered it');
  });
});

describe('the About page on the calendar alone', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('counts a day added by hand there only if the calendar makes it a golf day', async () => {
    vi.stubEnv('RUN_AT', '2026-12-06T21:31:20.583Z');
    const result = await getStaticProps({});
    if (!('props' in result)) throw new Error('About has no props');

    const onCalendar = new Set(calendarSummary.golfDates);
    // Days added by hand from a news link: the calendar makes 2025-02-01 (West
    // Palm Beach) a golf day, but never a day at Doral, which is not a golf
    // venue.
    expect(onCalendar.has('2025-02-01')).toBe(true);
    for (const date of ['2025-01-26', '2025-02-19', '2026-03-08']) expect(onCalendar.has(date), date).toBe(false);

    const { window } = result.props;
    expect(window).toEqual(getEvidenceWindows(getStatusData().events, onCalendar));
    expect(window.early.calendarCounted).toBeGreaterThan(0);
    expect(window.early.calendarCounted).toBeLessThan(window.early.counted);
  });
});

describe('the About page on moves filed under Bedminster', () => {
  it('says which ones count at the Virginia club, with the threshold the sync uses', async () => {
    const text = await aboutText();
    expect(text).toContain(
      `Factbase has filed parts of visits to his club near Washington under it on several days. So an arrival filed under Bedminster that the press pool logged at most ${DRIVE_MINUTES} minutes after it logged him leaving the White House counts at the club near Washington (labelled Washington, DC), and so does a departure filed there that the pool logged at most ${DRIVE_MINUTES} minutes before it logged him back. Either way, the pool must have logged no other arrival or departure of his in between (the same one logged again is not another), and an entry that says he arrived at or left some other place stays as Factbase filed it. A stop (“stops at …”) counts as an arrival whatever place it names, but one filed under either club may come between his leaving the White House and an arrival filed under Bedminster.`
    );
  });
});
