// utils/constants.ts
import statsJson from '../public/stats.json';

/** Base URL for the website */
export const SITE_URL = 'https://istrumpgolfing.today';

/** Site name for SEO and branding */
export const SITE_NAME = 'Is Trump Golfing Today?';

/** Default social sharing image. Generated at build time by
 * `scripts/generate-og.ts` so social unfurls reflect the current state.
 * The `?d=<date>` cache-buster is keyed off the daily build date so Twitter
 * (which caches OG images per-URL, aggressively) re-fetches when we publish
 * a new render. Without it, a card scraped on day 1 would keep showing
 * day-1 stats forever. */
export const DEFAULT_OG_IMAGE = `${SITE_URL}/files/og-default.png?d=${statsJson.currentDate}`;

/** December 1, 2025. Earlier versions of the site marked every day from this
 * date on as unverified, believing the calendar had started posting visits
 * days or weeks late. The delays were the site's own (its update process
 * stalled from December 2, 2025 to January 12, 2026; see the About page), and
 * the evidence for these days is of the same kind as before (the About page
 * compares the shares). The date is kept only so
 * the totals can report this window's share, for comparison with earlier
 * figures. How strong each day's evidence is lives in utils/evidence.ts. */
export const DECEMBER_2025_CUTOFF = '2025-12-01';

/** True for dates on or after DECEMBER_2025_CUTOFF. */
export const isSinceDecember2025 = (iso: string): boolean => iso >= DECEMBER_2025_CUTOFF;

/** Public URL of the upstream calendar source. Linked from the homepage
 * disclaimer and the about/methodology page. */
export const SOURCE_CALENDAR_URL = 'https://rollcall.com/factbase/trump/topic/calendar';
