import { describe, it, expect } from 'vitest';
import { isGolfVenue, resolveLocation, VENUE_LABELS } from '../utils/calendar';
import { GolfLocation } from '../types';

describe('isGolfVenue', () => {
  it('matches golf club / links / course venue names', () => {
    expect(isGolfVenue('Trump National Golf Club Bedminster')).toBe(true);
    expect(isGolfVenue('Trump International Golf Links Aberdeen')).toBe(true);
    expect(isGolfVenue('Trump International Golf Links and Hotel Ireland')).toBe(true);
    expect(isGolfVenue('East Potomac Golf Links')).toBe(true);
  });

  it('matches Turnberry, whose name lacks "golf club/links"', () => {
    expect(isGolfVenue('Trump Turnberry, Girvan, Scotland')).toBe(true);
  });

  it('does not match non-golf locations, nor Doral', () => {
    expect(isGolfVenue('The White House')).toBe(false);
    expect(isGolfVenue('Mar-a-Lago')).toBe(false);
    expect(isGolfVenue('Shannon Airport, Ireland')).toBe(false);
    expect(isGolfVenue('Trump National Doral Miami')).toBe(false);
    expect(isGolfVenue(null)).toBe(false);
  });
});

describe('resolveLocation', () => {
  it('resolves every club to the place it is in', () => {
    expect(resolveLocation('Trump International Golf Club West Palm Beach')).toBe(GolfLocation.WEST_PALM);
    expect(resolveLocation('Trump National Golf Club Jupiter')).toBe(GolfLocation.JUPITER_FL);
    expect(resolveLocation('Trump National Doral Miami')).toBe(GolfLocation.DORAL_FL);
    expect(resolveLocation('Trump National Golf Club Bedminster')).toBe(GolfLocation.BEDMINSTER);
    expect(resolveLocation('Trump National Golf Club Washington DC')).toBe(GolfLocation.WASHINGTON_DC);
    expect(resolveLocation('East Potomac Golf Links')).toBe(GolfLocation.WASHINGTON_DC);
    expect(resolveLocation('Trump National Golf Club Los Angeles')).toBe(GolfLocation.LOS_ANGELES);
    expect(resolveLocation('Trump Turnberry, Girvan, Scotland')).toBe(GolfLocation.SCOTLAND);
    expect(resolveLocation('Trump International Golf Links Aberdeen')).toBe(GolfLocation.SCOTLAND);
  });

  // Rollcall has published this venue both with and without the trailing town.
  it('resolves the Doonbeg venue with or without a trailing town', () => {
    expect(resolveLocation('Trump International Golf Links and Hotel Ireland')).toBe('Ireland');
    expect(resolveLocation('Trump International Golf Links and Hotel Ireland, Doonbeg')).toBe('Ireland');
    expect(resolveLocation('Trump International Golf Links and Hotel Ireland, Doonbeg, County Clare')).toBe('Ireland');
  });

  it('tolerates ampersand and spacing variants', () => {
    expect(resolveLocation('Trump International Golf Links & Hotel Ireland, Doonbeg')).toBe('Ireland');
    expect(resolveLocation('Trump  National   Golf Club Bedminster')).toBe('Bedminster, NJ');
  });

  it('never resolves places that are not golf venues', () => {
    // These once resolved to a label, so a day could borrow the label of
    // another stop. A golf day is labelled from its club only.
    expect(resolveLocation('The White House')).toBeNull();
    expect(resolveLocation('Mar-a-Lago')).toBeNull();
    expect(resolveLocation('Joint Base Andrews')).toBeNull();
  });

  it('returns null for unknown venues', () => {
    expect(resolveLocation('Some Course Nobody Has Mapped')).toBeNull();
    expect(resolveLocation('Shannon Airport, Ireland')).toBeNull();
  });

  it('maps only golf venues', () => {
    for (const venue of Object.keys(VENUE_LABELS)) {
      if (venue === 'Trump National Doral Miami') continue; // a club resort, mapped for hand-added days
      expect(isGolfVenue(venue), venue).toBe(true);
    }
  });
});
