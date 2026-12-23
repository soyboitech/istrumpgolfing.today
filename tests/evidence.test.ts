import { describe, it, expect } from 'vitest';
import { deriveGolfDays, type CalendarRow } from '../utils/calendar';
import { evidenceTier, isCountedGolfDay, isUncountedClubDay, TIER_INFO } from '../utils/evidence';
import { CALENDAR_URL } from '../utils/sync';
import { BEDMINSTER, DOONBEG, evidence, LATER, row, TURNBERRY } from './helpers';

describe('evidenceTier', () => {
  it('rates a day with an independent source as golf reported', () => {
    expect(evidenceTier({ url: 'https://apnews.com/article/x', evidence: evidence('stay') })).toBe('reported');
    // Hand-added days with no calendar entry rest on their source.
    expect(evidenceTier({ url: 'https://apnews.com/article/x', evidence: evidence('unlogged') })).toBe('reported');
  });

  it('rates a calendar day that logs golf play as golf reported', () => {
    expect(evidenceTier({ url: CALENDAR_URL, evidence: evidence('stay', { golfLogged: true }) })).toBe('reported');
  });

  it('otherwise follows the logged visit', () => {
    for (const kind of ['daytime', 'stay', 'short', 'arrival', 'evening'] as const) {
      expect(evidenceTier({ url: CALENDAR_URL, evidence: evidence(kind) })).toBe(kind);
    }
  });

  it('treats the factba.se and rollcall URLs, with or without a slash, as the calendar', () => {
    for (const url of [CALENDAR_URL, `${CALENDAR_URL}/`, 'https://factba.se/topic/calendar']) {
      expect(evidenceTier({ url, evidence: evidence('daytime') })).toBe('daytime');
    }
  });
});

describe('isCountedGolfDay', () => {
  const day = (kind: Parameters<typeof evidence>[0], type: 'golf' | 'arrival' = 'golf') => ({
    url: CALENDAR_URL,
    type,
    evidence: evidence(kind),
  });

  it('counts days at a club except evening visits and evening arrivals', () => {
    expect(isCountedGolfDay(day('daytime'))).toBe(true);
    expect(isCountedGolfDay(day('stay'))).toBe(true);
    expect(isCountedGolfDay(day('short'))).toBe(true);
    expect(isCountedGolfDay(day('evening'))).toBe(false);
    expect(isCountedGolfDay(day('arrival'))).toBe(false);
    expect(isUncountedClubDay(day('evening'))).toBe(true);
    expect(isUncountedClubDay(day('daytime'))).toBe(false);
  });

  it('counts an evening when golf is reported that day', () => {
    expect(isCountedGolfDay({ url: 'https://apnews.com/x', type: 'golf', evidence: evidence('evening') })).toBe(true);
  });

  it('ignores non-golf event types', () => {
    expect(isCountedGolfDay(day('daytime', 'arrival'))).toBe(false);
    expect(isUncountedClubDay(day('evening', 'arrival'))).toBe(false);
  });

  it('documents which tiers count', () => {
    expect(Object.entries(TIER_INFO).filter(([, t]) => !t.counted).map(([k]) => k)).toEqual(['arrival', 'evening']);
  });
});

describe('the day at a club resort tier', () => {
  const tierOn = (rows: CalendarRow[], date: string) => {
    const day = deriveGolfDays(rows, LATER).get(date);
    return day ? evidenceTier({ url: CALENDAR_URL, evidence: day.evidence }) : null;
  };
  const night = row('2027-07-09', '18:00:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER);
  const leaves = row('2027-07-10', '09:00:00', `The President departs ${BEDMINSTER} en route to Morristown Municipal Airport`, BEDMINSTER);
  const back = row('2027-07-10', '19:00:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER);

  it('does not say he spent the day there, nor the night before', () => {
    // A night at Bedminster, out at 9 AM, logged back at 7 PM.
    expect(tierOn([night, leaves, back], '2027-07-10')).toBe('stay');
    // A night at Bedminster, then back to Washington at 9 AM.
    expect(tierOn([night, leaves], '2027-07-10')).toBe('stay');
    // An overnight flight, then Turnberry at 10 AM local time: no night there before.
    const flight = [
      row('2027-07-23', '21:20:00', 'The President departs Joint Base Andrews for Turnberry, Scotland', 'Joint Base Andrews'),
      row('2027-07-24', '03:26:00', 'The President arrives at Glasgow Prestwick Airport [8:26 AM Local]', 'Glasgow Prestwick Airport'),
      row('2027-07-24', '05:00:00', 'The President arrives at Trump Turnberry [10:00 AM Local]', TURNBERRY),
    ];
    expect(tierOn(flight, '2027-07-24')).toBe('stay');
    const text = TIER_INFO.stay.description;
    expect(text).not.toMatch(/spent the day|night before/i);
    expect(text).toContain('started the day there or arrived before 3 PM local time');
  });

  it('allows for a day whose arrival there was not logged', () => {
    // Logged at Bedminster only from 7:30 PM, with no arrival and no night
    // there seen: when he got there is not known, so the 3 PM cutoff is not
    // applied. A night there can go unseen: on 2025-01-25 the calendar logged
    // him arriving only at Miami's airport, and on 01-27, after two nights at
    // Doral, it logged him there only from 5 PM.
    const dinner = row('2027-07-10', '19:30:00', 'The President hosts a dinner for supporters', BEDMINSTER);
    expect(tierOn([dinner], '2027-07-10')).toBe('stay');
    expect(TIER_INFO.stay.description).toContain('or his arrival was not logged');
  });

  it('names every resort where a day can be one', () => {
    const ABERDEEN = 'Trump International Golf Links Aberdeen';
    for (const [venue, town] of [[BEDMINSTER, 'Bedminster'], [TURNBERRY, 'Turnberry'], [ABERDEEN, 'Aberdeen'], [DOONBEG, 'Doonbeg']]) {
      const rows = [
        row('2027-07-09', '12:00:00', `The President arrives at ${venue}`, venue),
        row('2027-07-10', '12:00:00', 'White House Press Office: Travel/Photo lid called', venue),
      ];
      expect(tierOn(rows, '2027-07-10')).toBe('stay');
      expect(TIER_INFO.stay.description).toContain(town);
    }
  });
});
