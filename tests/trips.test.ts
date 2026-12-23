import { describe, it, expect } from 'vitest';
import { buildTrips, nightRegions, regionForLabel, regionForPlace } from '../utils/trips';
import { GolfLocation } from '../types';
import type { EtMoment } from '../utils/calendar';
import { BEDMINSTER, DC_CLUB, LATER, row, SCHEDULE, WPB } from './helpers';

describe('regions', () => {
  it('maps every golf-day label to a region', () => {
    for (const label of Object.values(GolfLocation)) {
      expect(regionForLabel(label), label).not.toBe('OTHER');
    }
    expect(regionForLabel(GolfLocation.LOS_ANGELES)).toBe('WEST');
    expect(regionForLabel(GolfLocation.WEST_PALM)).toBe('FL');
  });

  it('maps calendar places to regions', () => {
    expect(regionForPlace('Mar-a-Lago')).toBe('FL');
    expect(regionForPlace(WPB)).toBe('FL');
    expect(regionForPlace('Morristown Municipal Airport')).toBe('NJ');
    expect(regionForPlace(BEDMINSTER)).toBe('NJ');
    expect(regionForPlace(DC_CLUB)).toBe('DC');
    expect(regionForPlace('The White House')).toBe('DC');
    // White House rooms and misspellings are Washington too.
    expect(regionForPlace('East Room')).toBe('DC');
    expect(regionForPlace('The White Hose')).toBe('DC');
    expect(regionForPlace('National Medal of Honor Museum, Arlington, Texas')).toBe('OTHER');
    expect(regionForPlace('Kennedy Space Center')).toBe('OTHER');
    expect(regionForPlace('Shannon Airport, Ireland')).toBe('IRELAND');
    expect(regionForPlace('Glasgow Prestwick Airport, Glasgow, Scotland')).toBe('SCOTLAND');
    expect(regionForPlace('Trump National Golf Club Los Angeles')).toBe('WEST');
    expect(regionForPlace('Custer Farm, Chippewa Falls, WI')).toBe('OTHER');
  });
});

// A Bedminster weekend: arrives Friday evening, leaves Sunday afternoon.
const WEEKEND = [
  row('2026-07-31', '11:00:00', 'The President participates in a Bilateral Meeting with the Prime Minister of Japan', 'Oval Office', SCHEDULE),
  row('2026-07-31', '16:46:00', `The President departs Morristown Municipal Airport en route to ${BEDMINSTER}`, 'Morristown Municipal Airport'),
  row('2026-07-31', '17:05:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
  row('2026-08-01', '10:00:00', 'The President participates in Executive Time', BEDMINSTER, SCHEDULE),
  row('2026-08-01', '19:30:00', 'The President attends a MAGA Inc. Dinner', BEDMINSTER, SCHEDULE),
  row('2026-08-02', '16:36:00', `The President departs ${BEDMINSTER} en route to Morristown Municipal Airport`, BEDMINSTER),
  row('2026-08-02', '18:30:00', 'The President arrives at The White House', 'The White House'),
];

describe('nightRegions', () => {
  it('places each night at the last logged arrival, carrying it over nights without one', () => {
    const nights = nightRegions(WEEKEND, '2026-07-30', '2026-08-03', LATER);
    expect(Object.fromEntries(nights)).toEqual({
      '2026-07-30': 'DC',
      '2026-07-31': 'NJ',
      '2026-08-01': 'NJ',
      '2026-08-02': 'DC',
      '2026-08-03': 'DC',
    });
  });

  it('closes the previous night with an arrival before 5 AM', () => {
    const rows = [row('2025-06-08', '02:15:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER)];
    const nights = nightRegions(rows, '2025-06-07', '2025-06-08', LATER);
    expect(nights.get('2025-06-07')).toBe('NJ');
  });

  it('trusts the place an arrival names over a wrong location', () => {
    // 2025-11-16: the Joint Base Andrews arrival is filed at Palm Beach International Airport.
    const rows = [
      row('2025-11-15', '18:00:00', 'The President arrives at Mar-a-Lago', 'Mar-a-Lago'),
      row('2025-11-16', '20:59:00', 'The President arrives at Joint Base Andrews', 'Palm Beach International Airport'),
    ];
    const nights = nightRegions(rows, '2025-11-15', '2025-11-16', LATER);
    expect(Object.fromEntries(nights)).toEqual({ '2025-11-15': 'FL', '2025-11-16': 'DC' });
  });
});

describe('buildTrips', () => {
  const golf = [
    { date: '2026-08-01', region: 'NJ' as const },
    { date: '2026-07-31', region: 'NJ' as const },
    { date: '2026-07-19', region: 'DC' as const },
  ];

  it('groups the days of one stay into a trip and lists its business there', () => {
    expect(buildTrips(WEEKEND, golf, LATER, '2026-07-01')).toEqual([
      {
        region: 'NJ',
        start: '2026-07-31',
        end: '2026-08-02',
        departed: '2026-07-31',
        returned: '2026-08-02',
        days: 3,
        nights: 2,
        ongoing: false,
        golfDays: ['2026-07-31', '2026-08-01'],
        // The Oval Office meeting before he left is not business of the trip.
        officialEvents: ['Attends a MAGA Inc. Dinner'],
      },
    ]);
  });

  it('marks a trip still under way', () => {
    const now: EtMoment = { date: '2026-08-01', time: '12:00:00' };
    const [trip] = buildTrips(WEEKEND, golf.slice(1, 2), now, '2026-07-01');
    expect(trip).toMatchObject({ start: '2026-07-31', end: '2026-08-01', ongoing: true });
  });

  it('gives Washington-area days no trip', () => {
    expect(buildTrips(WEEKEND, golf.slice(2), LATER, '2026-07-01')).toEqual([]);
  });

  it('adds stops on the way to the round trip and counts their business', () => {
    // Like 2025-01-24: a White House event, a night in Las Vegas after a
    // speech there, then a Doral weekend.
    const rows = [
      row('2025-01-24', '09:00:00', 'The President holds a press conference with the Prime Minister of Japan', 'East Room', SCHEDULE),
      row('2025-01-24', '20:50:00', 'The President arrives at Harry Reid International Airport', 'Harry Reid International Airport, Las Vegas'),
      row('2025-01-25', '15:30:00', 'The President delivers remarks on tips and taxes', 'Circa Resort and Casino, Las Vegas'),
      row('2025-01-25', '21:30:00', 'The President arrives at Miami International Airport', 'Miami International Airport'),
      row('2025-01-27', '21:25:00', 'The President arrives at the White House', 'South Lawn'),
    ];
    const [trip] = buildTrips(rows, [{ date: '2025-01-26', region: 'FL' }], LATER, '2025-01-20');
    expect(trip).toMatchObject({
      region: 'FL',
      start: '2025-01-25',
      end: '2025-01-27',
      departed: '2025-01-24',
      returned: '2025-01-27',
      days: 3,
      officialEvents: ['Delivers remarks on tips and taxes'],
    });
  });
  it('flags the business the calendar logs on a trip, and not leisure or routine', () => {
    // Rows from trips the classifier once missed, and from ones it should not flag.
    const at = (date: string, details: string, location = 'Mar-a-Lago') =>
      row(date, '19:00:00', details, location, SCHEDULE);
    const rows = [
      row('2026-11-24', '18:00:00', 'The President arrives at Palm Beach International Airport', 'Palm Beach International Airport'),
      at('2026-11-24', 'The President addresses GOP senators at dinner at Mar-a-Lago'),
      at('2026-11-25', 'The President participates in FII Priority', 'Faena Hotel & Forum, Miami Beach, FL'),
      at('2026-11-25', 'The President hosts a candlelight fundraising dinner at Mar-a-Lago'),
      at('2026-11-26', 'The President streams remarks after National Guard shooting in Washington'),
      at('2026-11-26', 'The President participates in an Event with Seniors', 'The Villages Charter School, The Villages, FL'),
      at('2026-11-27', 'The President participates in The Forum Club of the Palm Beaches Dinner', 'Raymond F. Kravis Center for the Performing Arts'),
      // Not business: a text message, leisure, routine items.
      at('2026-11-24', 'Donald Trump replies to a text message from Jonas Gahr Støre, Prime Minister of Norway'),
      at('2026-11-25', 'The President attends the College Football National Championship Game', 'Hard Rock Stadium, Miami Gardens, FL'),
      at('2026-11-26', 'The President attends a halloween party'),
      at('2026-11-26', 'The President participates in a Tele-Rally [Note: Call in support of Florida GOP candidates]'),
      at('2026-11-27', 'The President departs Trump National Doral Miami en route to Faena Hotel & Forum', 'Trump National Doral Miami'),
      row('2026-11-28', '17:00:00', 'The President arrives at the White House', 'South Lawn'),
    ];
    const [trip] = buildTrips(rows, [{ date: '2026-11-25', region: 'FL' }], LATER, '2026-11-01');
    expect(trip.officialEvents).toEqual([
      'Addresses GOP senators at dinner at Mar-a-Lago',
      'Participates in FII Priority',
      'Hosts a candlelight fundraising dinner at Mar-a-Lago',
      'Streams remarks after National Guard shooting in Washington',
      'Participates in an Event with Seniors',
      'Participates in The Forum Club of the Palm Beaches Dinner',
    ]);
    const nato = [
      row('2026-11-24', '18:00:00', 'The President arrives at Palm Beach International Airport', 'Palm Beach International Airport'),
      at('2026-11-25', 'The President meets with the Secretary General of NATO [Note: Rescheduled from 4:00 PM]'),
      at('2026-11-26', 'The President announces disaster relief for Florida to address the Thanksgiving storms'),
      row('2026-11-28', '17:00:00', 'The President arrives at the White House', 'South Lawn'),
    ];
    expect(buildTrips(nato, [{ date: '2026-11-25', region: 'FL' }], LATER, '2026-11-01')[0].officialEvents).toEqual([
      'Meets with the Secretary General of NATO',
      'Announces disaster relief for Florida to address the Thanksgiving storms',
    ]);
  });
});
