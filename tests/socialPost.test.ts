import { describe, it, expect } from 'vitest';
import {
  buildMessage,
  leadSentence,
  MAX_POST_LENGTH,
  postLength,
  type PostStats,
  type TodayStats,
} from '../utils/socialPost';
import { BEDMINSTER, DC_CLUB, DOONBEG, LA_CLUB, TURNBERRY, WPB } from './helpers';

const today = (fields: Partial<TodayStats>): TodayStats => ({
  location: 'Bedminster, NJ',
  venue: 'Trump National Golf Club Bedminster',
  arrival: null,
  pool: true,
  reported: false,
  kind: 'short',
  ...fields,
});

describe('leadSentence', () => {
  it('gives the press pool arrival time when the pool logged one', () => {
    expect(leadSentence(today({ arrival: '09:42', kind: 'daytime' }))).toBe(
      'Yes. The press pool logged Trump arriving at Trump National Golf Club Bedminster at 9:42 AM ET today.'
    );
  });

  it('says the pool logged him when it did, without a time', () => {
    expect(leadSentence(today({}))).toBe('Yes. The press pool logged Trump at Trump National Golf Club Bedminster today.');
  });

  it('says a night at a resort only for a calendar stay the pool did not log', () => {
    expect(leadSentence(today({ pool: false, kind: 'stay' }))).toBe(
      'Yes. Trump spent last night at Trump National Golf Club Bedminster and is logged there today.'
    );
  });

  it('says a hand-added day was reported, not logged, and claims no night there', () => {
    const lead = leadSentence(
      today({ location: 'West Palm Beach, FL', venue: null, pool: false, reported: true, kind: 'unlogged' })
    );
    expect(lead).toBe('Yes. Trump was reported golfing at his club in West Palm Beach, FL today.');
    expect(lead).not.toMatch(/logged|last night/);
  });

  it('prefers what the pool logged on a hand-added day the calendar also logs', () => {
    expect(leadSentence(today({ reported: true, arrival: '10:05', kind: 'daytime' }))).toMatch(
      /^Yes\. The press pool logged Trump arriving at .* at 10:05 AM ET today\.$/
    );
  });

  it('never gives a schedule arrival time as the pool’s', () => {
    expect(leadSentence(today({ pool: false, arrival: '14:30', kind: 'stay' }))).toBe(
      'Yes. Trump spent last night at Trump National Golf Club Bedminster and is logged there today.'
    );
  });
});

describe('buildMessage', () => {
  // The counts of December 9, 2026.
  const both = (fields: Partial<PostStats> = {}): PostStats => ({
    today: today({}),
    totalGolfDays: 161,
    percentageGolfed: '23.4',
    estimatedTotalCost: 140_000_000,
    clubVisitsWithoutGolf: { total: 23 },
    daysAtClub: 184,
    percentageAtClub: '26.7',
    ...fields,
  });

  it('gives both counts: golf days, and the club visits without golf beside them', () => {
    expect(buildMessage(both())).toBe(
      'Yes. The press pool logged Trump at Trump National Golf Club Bedminster today. Golf days this term: 161 (23.4%). Club visits without golf: 23. Days at a club: 184 (26.7%). Estimated taxpayer travel cost: about $140M. https://istrumpgolfing.today'
    );
  });

  it('fits in a post at every club, with an arrival time and the largest counts a term can reach', () => {
    for (const venue of [BEDMINSTER, DC_CLUB, DOONBEG, LA_CLUB, TURNBERRY, WPB]) {
      const message = buildMessage(
        both({
          today: today({ venue, arrival: '10:42', kind: 'daytime' }),
          totalGolfDays: 999,
          percentageGolfed: '99.9',
          estimatedTotalCost: 999_000_000,
          clubVisitsWithoutGolf: { total: 199 },
          daysAtClub: 1198,
          percentageAtClub: '99.9',
        })
      );
      expect(message, venue).toContain('Club visits without golf: 199. Days at a club: 1198 (99.9%).');
      expect(postLength(message), venue).toBeLessThanOrEqual(MAX_POST_LENGTH);
    }
  });

  it('gives golf days only when both counts would not fit', () => {
    const venue = 'Trump International Golf Links and Hotel Ireland, Doonbeg, County Clare, Ireland';
    const message = buildMessage(both({ today: today({ venue, arrival: '10:42', kind: 'daytime' }) }));
    expect(message).not.toContain('Club visits without golf');
    expect(message).toContain('That makes 161 golf days this term (23.4% of days)');
    expect(postLength(message)).toBeLessThanOrEqual(MAX_POST_LENGTH);
  });

  it('gives golf days only when there are no club visits without golf, or the file has none', () => {
    for (const stats of [
      both({ clubVisitsWithoutGolf: { total: 0 }, daysAtClub: 161 }),
      both({ clubVisitsWithoutGolf: undefined, daysAtClub: undefined, percentageAtClub: undefined }),
    ]) {
      expect(buildMessage(stats)).toBe(
        'Yes. The press pool logged Trump at Trump National Golf Club Bedminster today. That makes 161 golf days this term (23.4% of days), about $140M in taxpayer travel costs by our estimate. Track it: https://istrumpgolfing.today'
      );
    }
  });

  it('adds the totals and the link', () => {
    expect(
      buildMessage({ today: today({}), totalGolfDays: 160, percentageGolfed: '23.3', estimatedTotalCost: 140_000_000 })
    ).toBe(
      'Yes. The press pool logged Trump at Trump National Golf Club Bedminster today. That makes 160 golf days this term (23.3% of days), about $140M in taxpayer travel costs by our estimate. Track it: https://istrumpgolfing.today'
    );
  });
});
