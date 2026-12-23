// utils/evidence.ts
//
// What we know about each day at a golf club, and which days count as golf
// days. The rule, in one place so every page, the stats build and the social
// posts agree:
//
//   A day at a Trump golf club counts as a golf day unless the only thing
//   logged is an evening there: a first arrival at or after 3 PM local time,
//   either to spend the night at a club resort ("arrival") or for a dinner,
//   fundraiser or reception ("evening"). Those days stay in the data and on
//   the calendar, marked as not counted. A day counts regardless of times when
//   an independent source or the calendar itself reports golf.

import { isGolfEventType, type EventData, type VisitKind } from '../types';

/** True for days sourced from the calendar itself (with or without a trailing slash). */
export const isCalendarUrl = (url: string | undefined | null): boolean =>
  !url || /rollcall\.com\/factbase|factba\.se/i.test(url);

export type EvidenceTier = 'reported' | 'daytime' | 'stay' | 'short' | 'arrival' | 'evening';

/** Strongest evidence first. */
export const EVIDENCE_TIERS: readonly EvidenceTier[] = [
  'reported',
  'daytime',
  'stay',
  'short',
  'arrival',
  'evening',
] as const;

export interface TierInfo {
  label: string;
  description: string;
  counted: boolean;
}

export const TIER_INFO: Record<EvidenceTier, TierInfo> = {
  reported: {
    label: 'Golf reported',
    description:
      'An independent source (news report, photo, video or post) or the calendar itself reports golf that day.',
    counted: true,
  },
  daytime: {
    label: 'Daytime visit logged',
    description:
      'The calendar logged him arriving at the club before 3 PM local time and staying 2.5 hours or more.',
    counted: true,
  },
  stay: {
    label: 'Day at a club resort',
    description:
      'He was staying at a club resort (Bedminster, Turnberry, Aberdeen, Doonbeg) and started the day there or arrived before 3 PM local time, or his arrival was not logged; play itself was not logged.',
    counted: true,
  },
  short: {
    label: 'Short or partly logged visit',
    description: 'A visit under 2.5 hours, or one whose arrival or departure was not logged.',
    counted: true,
  },
  arrival: {
    label: 'Evening arrival',
    description:
      'Arrived at a club resort at or after 3 PM local time to spend the night. Not counted as a golf day.',
    counted: false,
  },
  evening: {
    label: 'Evening event only',
    description:
      'First arrived at or after 3 PM local time and left that evening (dinners, fundraisers, receptions). Not counted as a golf day.',
    counted: false,
  },
};

const KIND_TIER: Record<VisitKind, EvidenceTier> = {
  daytime: 'daytime',
  stay: 'stay',
  short: 'short',
  arrival: 'arrival',
  evening: 'evening',
  // No calendar entry at a club: only possible for a hand-added day, which
  // then rests on its independent source.
  unlogged: 'reported',
};

/** Evidence tier of a day in golf-events.json. */
export const evidenceTier = (event: Pick<EventData, 'url' | 'evidence'>): EvidenceTier => {
  if (!isCalendarUrl(event.url)) return 'reported';
  const evidence = event.evidence;
  if (!evidence) return 'short';
  if (evidence.golfLogged) return 'reported';
  return KIND_TIER[evidence.kind];
};

/** True when the day counts toward golf-day totals (see the rule above). */
export const isCountedGolfDay = (event: Pick<EventData, 'url' | 'evidence' | 'type'>): boolean =>
  isGolfEventType(event.type) && TIER_INFO[evidenceTier(event)].counted;

/** True for days at a golf club that do not count as golf days. */
export const isUncountedClubDay = (event: Pick<EventData, 'url' | 'evidence' | 'type'>): boolean =>
  isGolfEventType(event.type) && !TIER_INFO[evidenceTier(event)].counted;

/**
 * The venue a day is attributed to when it is not a Trump property, else
 * null. East Potomac Golf Links, a public course, is a golf venue
 * (utils/calendar.ts VENUE_LABELS): on 2026-06-28 the pool logged him there
 * from 9:04 AM, before he reached his Virginia club at 11:41. Copy that would
 * call the place one of his clubs names the course instead.
 */
export const nonTrumpCourse = (event: Pick<EventData, 'evidence'> | null | undefined): string | null => {
  const venue = event?.evidence?.venue;
  return venue && !/\btrump\b/i.test(venue) ? venue : null;
};
