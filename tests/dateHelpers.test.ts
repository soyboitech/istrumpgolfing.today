import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  daysInOfficeThrough,
  formatLocalISO,
  formatShortDate,
  getEasternTimeDate,
  getEasternTimeISO,
} from '../utils/dateHelpers';

afterEach(() => {
  vi.useRealTimers();
});

describe('formatLocalISO', () => {
  it('formats local-time date without UTC shift', () => {
    // Construct a local-time Date for a specific calendar day. toISOString()
    // would shift it for any TZ west of UTC; formatLocalISO must not.
    const d = new Date(2026, 0, 5, 23, 30, 0); // 2026-01-05 23:30 local
    expect(formatLocalISO(d)).toBe('2026-01-05');
  });

  it('zero-pads month and day', () => {
    const d = new Date(2026, 2, 7); // 2026-03-07
    expect(formatLocalISO(d)).toBe('2026-03-07');
  });
});

describe('formatShortDate', () => {
  it('renders a YYYY-MM-DD string as "MMM D, YYYY" without timezone shift', () => {
    expect(formatShortDate('2025-01-20')).toBe('Jan 20, 2025');
    expect(formatShortDate('2026-12-31')).toBe('Dec 31, 2026');
  });

  it('strips leading zeros from the day', () => {
    expect(formatShortDate('2025-03-05')).toBe('Mar 5, 2025');
  });
});

describe('getEasternTimeDate / getEasternTimeISO', () => {
  it('returns UTC midnight on the ET calendar date', () => {
    // Pick a moment unambiguously inside ET's calendar day (mid-afternoon UTC
    // is mid-morning to early afternoon ET regardless of EST/EDT).
    vi.setSystemTime(new Date('2026-04-28T18:00:00Z'));

    const d = getEasternTimeDate();
    expect(d.toISOString()).toBe('2026-04-28T00:00:00.000Z');
    expect(getEasternTimeISO()).toBe('2026-04-28');
  });

  it('returns the previous calendar day when UTC has rolled over but ET has not', () => {
    // 02:00 UTC on 2026-04-29 = 22:00 EDT on 2026-04-28
    vi.setSystemTime(new Date('2026-04-29T02:00:00Z'));

    expect(getEasternTimeISO()).toBe('2026-04-28');
  });
});

describe('daysInOfficeThrough', () => {
  it('counts the first day and today', () => {
    expect(daysInOfficeThrough('2025-01-20', '2025-01-20')).toBe(1);
    expect(daysInOfficeThrough('2025-01-20', '2025-01-21')).toBe(2);
    // 685 whole days have passed by Dec 6, 2026; that day is the 686th.
    expect(daysInOfficeThrough('2025-01-20', '2026-12-06')).toBe(686);
  });
});
