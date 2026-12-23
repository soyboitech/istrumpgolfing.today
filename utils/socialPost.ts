// utils/socialPost.ts
//
// The text of the daily social post, built from public/stats.json. It says
// what was logged or reported rather than asserting a round: the calendar
// records where he was, not whether he played. It gives both counts the site
// tracks: golf days, and the club visits without golf beside them.

import type { VisitKind } from '../types';

/** The `today` block of public/stats.json (see scripts/generate-stats.ts). */
export interface TodayStats {
  location: string;
  venue: string | null;
  arrival: string | null;
  /** True when the press pool logged him at the club today. */
  pool?: boolean;
  /** True when the day rests on an independent report added by hand, not on the calendar. */
  reported?: boolean;
  /** How the calendar logs the day (see types.ts VisitKind). */
  kind?: VisitKind | null;
}

export interface PostStats {
  today: TodayStats | null;
  totalGolfDays: number;
  percentageGolfed: string;
  estimatedTotalCost: number;
  /**
   * Club visits without golf: evening events and evening arrivals, tracked
   * beside the golf days (utils/evidence.ts). Absent from a stats.json
   * written before they were tracked.
   */
  clubVisitsWithoutGolf?: { total: number };
  /** Golf days plus club visits without golf. */
  daysAtClub?: number;
  /** Their share of the days in office, e.g. "26.7". */
  percentageAtClub?: string;
}

const SITE_URL = 'https://istrumpgolfing.today';

/** Bluesky's limit on the text of a post, in characters. */
export const MAX_POST_LENGTH = 300;

/** Length by character, not by UTF-16 unit, which is how Bluesky counts plain text like ours. */
export const postLength = (text: string): number => [...text].length;

export const formatCost = (cost: number): string =>
  cost >= 1_000_000 ? `$${Math.round(cost / 1_000_000)}M` : `$${cost.toLocaleString()}`;

/** "09:42" (ET, 24-hour) -> "9:42 AM". */
export const formatClock = (hhmm: string): string => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/**
 * The opening sentence. Today's rows count only once the press pool has
 * logged them, so an arrival time on a pool-logged day is the pool's. A day
 * can also count because he spent the night at a club resort and the press
 * office filed only a lid or call time from there, or because a news report,
 * photo or post added by hand reports golf.
 */
export const leadSentence = (today: TodayStats | null): string => {
  const where = today?.venue ?? `his club in ${today?.location ?? 'an unknown location'}`;
  if (today?.pool && today.arrival) {
    return `Yes. The press pool logged Trump arriving at ${where} at ${formatClock(today.arrival)} ET today.`;
  }
  if (today?.pool) return `Yes. The press pool logged Trump at ${where} today.`;
  if (today?.reported) return `Yes. Trump was reported golfing at ${where} today.`;
  if (today?.kind === 'stay') return `Yes. Trump spent last night at ${where} and is logged there today.`;
  return `Yes. The presidential calendar places Trump at ${where} today.`;
};

/** Golf days only: the post as it was before club visits without golf were tracked. */
const golfDaysMessage = (stats: PostStats): string =>
  `${leadSentence(stats.today)} That makes ${stats.totalGolfDays} golf days this term (${stats.percentageGolfed}% of days), about ${formatCost(stats.estimatedTotalCost)} in taxpayer travel costs by our estimate. Track it: ${SITE_URL}`;

/**
 * Both counts. Each is named first and its number given after the name, so
 * it reads right for any count, and the sentences are short: with the
 * longest venue name and an arrival time, a sentence like the one above for
 * each count would not fit in a post.
 */
const bothCountsMessage = (stats: PostStats, visits: number, daysAtClub: number): string => {
  const share = stats.percentageAtClub ? ` (${stats.percentageAtClub}%)` : '';
  return `${leadSentence(stats.today)} Golf days this term: ${stats.totalGolfDays} (${stats.percentageGolfed}%). Club visits without golf: ${visits}. Days at a club: ${daysAtClub}${share}. Estimated taxpayer travel cost: about ${formatCost(stats.estimatedTotalCost)}. ${SITE_URL}`;
};

/**
 * The post: both counts when there are club visits without golf to report
 * and the text fits, otherwise golf days only.
 */
export const buildMessage = (stats: PostStats): string => {
  const visits = stats.clubVisitsWithoutGolf?.total ?? 0;
  if (visits > 0 && stats.daysAtClub !== undefined) {
    const message = bothCountsMessage(stats, visits, stats.daysAtClub);
    if (postLength(message) <= MAX_POST_LENGTH) return message;
  }
  return golfDaysMessage(stats);
};
