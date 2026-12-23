import { describe, it, expect } from 'vitest';
import {
  classifyVisit,
  deriveGolfDays,
  effectiveMinutes,
  isLoggedRow,
  isPlaceholderRow,
  isPresenceRow,
  rowsByDate,
  rowVenue,
  sleptAt,
  type EtMoment,
} from '../utils/calendar';
import { GolfLocation } from '../types';
import {
  BEDMINSTER,
  DC_CLUB,
  DOONBEG,
  DORAL,
  EAST_POTOMAC,
  LA_CLUB,
  LATER,
  row,
  SCHEDULE,
  TURNBERRY,
  visit,
  WPB,
} from './helpers';

describe('isPlaceholderRow', () => {
  it('flags forecast, cancelled and postponed rows', () => {
    expect(isPlaceholderRow({ details: 'TBD: The President arrives Sterling, Virginia' })).toBe(true);
    expect(isPlaceholderRow({ details: 'CANCELLED: The President departs the White House' })).toBe(true);
    expect(isPlaceholderRow({ details: 'POSTPONED: Rally' })).toBe(true);
    expect(isPlaceholderRow({ details: 'The President arrives at Joint Base Andrews' })).toBe(false);
  });
});

describe('isLoggedRow', () => {
  const now: EtMoment = { date: '2026-08-04', time: '12:00:00' };

  it('ignores untimed, forecast and cancelled rows', () => {
    expect(isLoggedRow(row('2026-08-01', null, 'The President plays golf', DC_CLUB), now)).toBe(false);
    expect(
      isLoggedRow(row('2026-08-01', '10:00:00', 'TBD: The President arrives Sterling, Virginia', BEDMINSTER, SCHEDULE), now)
    ).toBe(false);
    expect(
      isLoggedRow(row('2026-08-01', '10:00:00', `CANCELLED: The President arrives at ${DC_CLUB}`, DC_CLUB, SCHEDULE), now)
    ).toBe(false);
  });

  it('ignores rows dated after today', () => {
    expect(isLoggedRow(row('2026-08-05', '09:00:00', `The President arrives at ${DC_CLUB}`, DC_CLUB), now)).toBe(false);
  });

  it('counts only pool rows timed by now on the current day', () => {
    expect(isLoggedRow(row('2026-08-04', '09:00:00', `The President arrives at ${DC_CLUB}`, DC_CLUB), now)).toBe(true);
    expect(isLoggedRow(row('2026-08-04', '13:00:00', `The President arrives at ${DC_CLUB}`, DC_CLUB), now)).toBe(false);
    // The published schedule is a plan until the day is over...
    expect(
      isLoggedRow(row('2026-08-04', '08:00:00', 'The President participates in Executive Time', DC_CLUB, SCHEDULE), now)
    ).toBe(false);
    // ...unless the row carries the actual time...
    expect(
      isLoggedRow(
        row('2026-08-04', '08:00:00', 'The President departs the White House [8:05 AM Actual]', 'The White House', SCHEDULE),
        now
      )
    ).toBe(true);
    // ...which "sometime after" does not give.
    expect(
      isLoggedRow(
        row('2026-08-04', '08:00:00', 'The President arrives Bedminster, NJ [Actual: Sometime after 7:51 AM. No pool arrival time]', BEDMINSTER, SCHEDULE),
        now
      )
    ).toBe(false);
  });

  it('counts schedule rows from earlier days', () => {
    expect(
      isLoggedRow(row('2026-08-03', '08:00:00', 'The President participates in Executive Time', DC_CLUB, SCHEDULE), now)
    ).toBe(true);
  });
});

describe('effectiveMinutes', () => {
  it('prefers an actual-time note', () => {
    const r = row(
      '2025-09-14',
      '17:20:00',
      'The President departs Bedminster, New Jersey, en route the White House [6:19 PM Actual]',
      BEDMINSTER,
      SCHEDULE
    );
    expect(effectiveMinutes(r)).toBe(18 * 60 + 19);
  });

  it('moves an actual local time onto the Eastern clock', () => {
    // Scheduled 8:20 PM local (15:20 ET), arrived 9:34 PM local: 16:34 ET.
    const r = row('2025-07-25', '15:20:00', 'The President arrives Turnberry, Scotland [8:20 PM Local; 9:34 PM Actual]', TURNBERRY, SCHEDULE);
    expect(effectiveMinutes(r)).toBe(16 * 60 + 34);
    // A local note with no actual time keeps the Eastern time.
    expect(effectiveMinutes(row('2026-09-12', '10:00:00', `The President arrives at ${DOONBEG} [3:00 PM Local]`, DOONBEG))).toBe(600);
  });

  it('reads the later "[Actual: 3:20 PM]" format', () => {
    const r = row('2025-08-16', '14:30:00', `The President arrives at ${DC_CLUB} [Actual: 3:20 PM]`, DC_CLUB, SCHEDULE);
    expect(effectiveMinutes(r)).toBe(15 * 60 + 20);
    const toAndrews = row('2025-08-16', '18:00:00', 'The President departs the White House [Actual: 6:12 PM to Joint Base Andrews]', 'The White House', SCHEDULE);
    expect(effectiveMinutes(toAndrews)).toBe(18 * 60 + 12);
  });

  it('moves a planned time up to a "sometime after" bound, never back', () => {
    const r = row('2025-06-20', '15:10:00', 'The President arrives Bedminster, NJ [Actual: Sometime after 3:51 PM. No pool arrival time]', BEDMINSTER, SCHEDULE);
    expect(effectiveMinutes(r)).toBe(15 * 60 + 51);
    const late = row('2025-07-11', '21:30:00', 'The President and The First Lady arrive Bedminster, NJ [Actual sometime after 9:05 PM]', BEDMINSTER, SCHEDULE);
    expect(effectiveMinutes(late)).toBe(21 * 60 + 30);
  });

  it('reads approximate actual times and actual start times', () => {
    const rome = row('2026-02-19', '14:30:00', 'The President participates in a Podcast Interview [Actual: Approximately 3:45 PM]', 'The Varsity, Rome, GA', SCHEDULE);
    expect(effectiveMinutes(rome)).toBe(15 * 60 + 45);
    // 7:00 PM in Des Moines is 20:00 ET, so a 7:19 PM start is 20:19 ET.
    const iowa = row('2025-07-03', '20:00:00', 'The President participates in the Salute to America Celebration [7:00 PM Local; Actual Start: 7:19 PM Local]', 'Iowa State Fairgrounds, Des Moines, IA', SCHEDULE);
    expect(effectiveMinutes(iowa)).toBe(20 * 60 + 19);
  });

  it('returns null for untimed rows', () => {
    expect(effectiveMinutes(row('2025-07-26', null, 'The President plays golf with Eric Trump.', TURNBERRY))).toBeNull();
  });
});

describe('rowVenue', () => {
  it('uses a golf venue named in an arrival or departure when the location is not a club', () => {
    expect(
      rowVenue({
        location: 'The White House',
        details: `The President arrives at ${DC_CLUB} via a slow drive around Memorial Circle`,
      })
    ).toBe(DC_CLUB);
    expect(
      rowVenue({
        location: 'Morristown Municipal Airport',
        details: `The President and The First Lady depart ${BEDMINSTER} en route to Morristown Municipal Airport`,
      })
    ).toBe(BEDMINSTER);
  });

  it('keeps the location of a departure for a club', () => {
    expect(
      rowVenue({ location: 'The White House', details: `The President departs the White House for ${DC_CLUB}` })
    ).toBe('The White House');
  });

  it('keeps a club location as it is', () => {
    expect(rowVenue({ location: DOONBEG, details: `The President arrives at the first tee of ${DOONBEG}` })).toBe(DOONBEG);
  });
});

describe('classifyVisit', () => {
  it('describes a daytime visit', () => {
    const rows = [
      row('2025-08-16', '11:51:00', `The President arrives at ${DC_CLUB} to golf with Bret Baier and Steve Witkoff`, DC_CLUB),
      row('2025-08-16', '16:30:00', `The President departs ${DC_CLUB} for the White House`, DC_CLUB),
    ];
    expect(classifyVisit(rows, DC_CLUB, LATER)).toEqual({
      venue: DC_CLUB,
      arrival: '11:51',
      departure: '16:30',
      hours: 4.7,
      visits: 1,
      kind: 'daytime',
      golfLogged: true,
      pool: true,
      scheduleTimes: false,
    });
  });

  it('sums the hours of separate visits instead of spanning first arrival to last departure', () => {
    // 2025-03-16: golf 8:38 AM-2:42 PM, back at Mar-a-Lago, dinner at the club 7:43-9:15 PM.
    const rows = [...visit('2025-03-16', WPB, '08:38:00', '14:42:00'), ...visit('2025-03-16', WPB, '19:43:00', '21:15:00')];
    expect(classifyVisit(rows, WPB, LATER)).toMatchObject({
      kind: 'daytime',
      arrival: '08:38',
      departure: '21:15',
      hours: 7.6,
      visits: 2,
    });
  });

  it('treats a movement logged twice (schedule and pool) as one, at the time the pool logged', () => {
    const rows = [
      row('2026-04-12', '11:00:00', `The President arrives at ${WPB}`, WPB, SCHEDULE),
      row('2026-04-12', '11:05:00', `The President arrives at ${WPB}`, WPB),
      row('2026-04-12', '18:00:00', `The President departs ${WPB}`, WPB, SCHEDULE),
      row('2026-04-12', '18:30:00', `The President departs ${WPB}`, WPB),
    ];
    expect(classifyVisit(rows, WPB, LATER)).toMatchObject({
      arrival: '11:05',
      departure: '18:30',
      hours: 7.4,
      visits: 1,
      pool: true,
      scheduleTimes: false,
    });
  });

  it('does not take a lid filed at the club for the pool logging him there', () => {
    // 2025-03-21: the scheduled arrival at Bedminster and the press office's lid.
    const rows = [
      row('2025-03-21', '18:30:00', `The President arrives ${BEDMINSTER}`, BEDMINSTER, SCHEDULE),
      row('2025-03-21', '18:50:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
    ];
    expect(classifyVisit(rows, BEDMINSTER, LATER)).toMatchObject({
      kind: 'arrival',
      arrival: '18:30',
      pool: false,
      scheduleTimes: true,
    });
  });

  it('marks a visit under 2.5 hours as short', () => {
    expect(classifyVisit(visit('2026-04-05', DC_CLUB, '10:02:00', '11:40:00'), DC_CLUB, LATER)).toMatchObject({
      kind: 'short',
      hours: 1.6,
    });
  });

  it('marks an arrival at or after 3 PM that leaves the same evening as an evening visit', () => {
    expect(classifyVisit(visit('2025-04-24', DC_CLUB, '19:25:00', '21:05:00'), DC_CLUB, LATER).kind).toBe('evening');
  });

  it('takes a stop the pool logged there as his arrival', () => {
    // On 2026-06-28 the pool logged "The President stops at East Potomac Golf
    // Links" when he got there. A stop at or after 3 PM is an evening.
    const stop = [
      row('2026-07-12', '16:04:00', `The President stops at ${EAST_POTOMAC} with Doug Burgum`, EAST_POTOMAC),
      row('2026-07-12', '16:56:00', `The President departs ${EAST_POTOMAC} en route to The White House`, EAST_POTOMAC),
    ];
    expect(classifyVisit(stop, EAST_POTOMAC, { date: '2026-07-12', time: '16:30:00' })).toMatchObject({
      kind: 'evening',
      arrival: '16:04',
    });
    expect(classifyVisit(stop, EAST_POTOMAC, LATER)).toMatchObject({ kind: 'evening', arrival: '16:04', hours: 0.9 });
    const dinner = [row('2026-07-12', '17:04:00', `The President stops by a dinner at ${DC_CLUB}`, DC_CLUB)];
    expect(classifyVisit(dinner, DC_CLUB, LATER)).toMatchObject({ kind: 'evening', arrival: '17:04' });
    // Leaving "with stops at different sites" is a departure, not an arrival:
    // when he got to the club was not logged.
    const leaving = [
      row('2026-07-12', '16:30:00', `The President departs ${DC_CLUB} for the White House, with stops at different sites around Washington`, DC_CLUB),
    ];
    expect(classifyVisit(leaving, DC_CLUB, LATER)).toMatchObject({ kind: 'short', arrival: null, departure: '16:30' });
  });

  it('marks an evening arrival at a resort where he spends the night', () => {
    const rows = [
      // A press lid filed under the destination before he gets there.
      row('2026-06-05', '20:48:01', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
      row('2026-06-05', '21:00:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
    ];
    expect(classifyVisit(rows, BEDMINSTER, LATER)).toMatchObject({ kind: 'arrival', arrival: '21:00' });
  });

  it('judges the 3 PM cutoff on the venue clock', () => {
    // 8:06 PM Eastern is 5:06 PM in Los Angeles: an evening, not a late daytime visit.
    const la = [
      row('2026-08-04', '20:06:00', `The President arrives at ${LA_CLUB} [5:06 PM Local]`, LA_CLUB),
      row('2026-08-04', '23:29:00', `The President departs ${LA_CLUB} [8:29 PM Local]`, LA_CLUB),
    ];
    expect(classifyVisit(la, LA_CLUB, LATER).kind).toBe('evening');
    // 10:00 AM Eastern is 3:00 PM at Doonbeg.
    const doonbeg = [row('2026-09-12', '10:00:00', `The President arrives at ${DOONBEG} [3:00 PM Local]`, DOONBEG)];
    expect(classifyVisit(doonbeg, DOONBEG, LATER).kind).toBe('arrival');
  });

  it('treats a day that starts at a resort as a stay, ignoring moves within the property', () => {
    const rows = [
      row('2026-09-13', '03:00:00', 'The President participates in Executive Time [8:00 AM Local]', DOONBEG, SCHEDULE),
      row('2026-09-13', '08:59:00', `The President arrives at the first tee of ${DOONBEG} [1:59 PM Local]`, DOONBEG),
      row('2026-09-13', '14:15:00', `The President departs ${DOONBEG} en route to Shannon Airport, Ireland [7:15 PM Local]`, DOONBEG),
    ];
    const ev = classifyVisit(rows, DOONBEG, LATER);
    expect(ev).toMatchObject({ kind: 'stay', arrival: null, departure: '14:15' });
    // Going to the first tee at a tournament is not golf play.
    expect(ev.golfLogged).toBe(false);
    // A night there starts the day there too, with nothing else logged first.
    expect(classifyVisit(rows.slice(1), DOONBEG, LATER, true)).toMatchObject({
      kind: 'stay',
      arrival: null,
      departure: '14:15',
    });
  });

  it('closes a late-night return on the previous day', () => {
    const rows = [
      row('2025-06-08', '02:15:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
      row('2025-06-08', '15:45:00', 'The President departs Bedminster, New Jersey, en route to Hagerstown, Maryland', BEDMINSTER, SCHEDULE),
    ];
    // The 2:15 AM arrival ends the night before: he slept there, and the day
    // has no arrival of its own.
    const slept = sleptAt(rowsByDate(rows), BEDMINSTER, '2025-06-08', LATER);
    expect(slept).toBe(true);
    expect(classifyVisit(rows, BEDMINSTER, LATER, slept)).toMatchObject({ kind: 'stay', arrival: null });
    // Without that night the 2:15 AM arrival belongs to the evening before,
    // and all the day shows is him leaving, on the White House's schedule.
    expect(classifyVisit(rows, BEDMINSTER, LATER)).toMatchObject({
      kind: 'short',
      arrival: null,
      departure: '15:45',
      pool: false,
    });
  });

  it('does not make a day at a resort of a departure alone', () => {
    // 2026-12-05: the pool logged him arriving at the Virginia club at 11:09
    // AM, then filed his 4:45 PM departure for the White House under
    // Bedminster. He reached the White House 35 minutes later.
    const rows = [
      row('2026-12-05', '10:35:00', `The President departs The White House en route to ${DC_CLUB}`, 'The White House'),
      row('2026-12-05', '11:09:00', `The President arrives at ${DC_CLUB}`, DC_CLUB),
      row('2026-12-05', '16:45:00', `The President departs ${BEDMINSTER} en route to The White House`, BEDMINSTER),
      row('2026-12-05', '17:20:00', 'The President arrives at The White House', 'The White House'),
    ];
    // With no night there and no "The President ..." row logged there before
    // it, a departure of his logged there makes it a visit whose arrival was
    // not logged, as at any club.
    expect(classifyVisit(rows, BEDMINSTER, LATER)).toMatchObject({ kind: 'short', arrival: null, departure: '16:45' });
    expect(deriveGolfDays(rows, LATER).get('2026-12-05')).toMatchObject({
      venue: DC_CLUB,
      location: GolfLocation.WASHINGTON_DC,
      evidence: { kind: 'short', arrival: '11:09' },
    });
    // After a night there, leaving is the end of a day there.
    const night = row('2026-12-04', '19:00:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER);
    const slept = sleptAt(rowsByDate([night, ...rows]), BEDMINSTER, '2026-12-05', LATER);
    expect(slept).toBe(true);
    expect(classifyVisit(rows, BEDMINSTER, LATER, slept)).toMatchObject({ kind: 'stay', arrival: null });
  });

  it('keeps a resort day with nothing logged there but a call time and a lid', () => {
    // 2025-01-26: he landed in Miami at 9:30 PM the evening before, but his
    // arrival at Doral was not logged. That day the calendar's only rows at
    // Doral are the pool's call time, a lid and an untimed note that he had no
    // public events. The calendar gives him no night there and no movement:
    // still a day there.
    const evening = [
      row('2025-01-25', '21:30:00', 'The President arrives at Miami International Airport', 'Miami International Airport'),
      row('2025-01-25', '21:54:00', 'White House Press Office: Travel/Photo lid called', DORAL),
    ];
    const rows = [
      row('2025-01-26', null, 'The President has no public events scheduled.', DORAL),
      row('2025-01-26', '09:00:00', 'Out-of-Town Pool Call Time', DORAL),
      row('2025-01-26', '09:42:00', 'White House Press Office: Travel/Photo lid called', DORAL),
    ];
    // The premise. If sleptAt ever finds that night, this test no longer
    // covers a resort day without one.
    expect(sleptAt(rowsByDate([...evening, ...rows]), DORAL, '2025-01-26', LATER)).toBe(false);
    expect(classifyVisit(rows, DORAL, LATER)).toMatchObject({
      kind: 'stay',
      arrival: null,
      departure: null,
      pool: false,
    });
  });

  it('accepts golf logged without a time once the day is over', () => {
    const rows = [
      row('2025-07-26', null, 'The President plays golf with Eric Trump. No timeframe was provided.', TURNBERRY, SCHEDULE),
      row('2025-07-26', '04:00:00', 'The President participates in Executive Time [9:00 AM Local]', TURNBERRY, SCHEDULE),
    ];
    expect(classifyVisit(rows, TURNBERRY, LATER)).toMatchObject({ kind: 'stay', golfLogged: true });
    expect(classifyVisit(rows, TURNBERRY, { date: '2025-07-26', time: '23:00:00' }).golfLogged).toBe(false);
  });

  it('records when only the published schedule places him at the club', () => {
    const rows = [
      row('2025-05-26', '09:00:00', `The President arrives at ${DC_CLUB}`, DC_CLUB, SCHEDULE),
      row('2025-05-26', '14:00:00', `The President departs ${DC_CLUB}`, DC_CLUB, SCHEDULE),
    ];
    expect(classifyVisit(rows, DC_CLUB, LATER)).toMatchObject({ kind: 'daytime', pool: false, scheduleTimes: true });
  });

  it('dates a "sometime after" arrival from its bound, not as logged by the pool', () => {
    // Planned for 2:30 PM; the note puts the arrival after 3:51 PM, an evening arrival.
    const rows = [
      row('2025-06-20', '14:30:00', 'The President arrives Bedminster, NJ [Actual: Sometime after 3:51 PM. No pool arrival time]', BEDMINSTER, SCHEDULE),
      row('2025-06-20', '16:02:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
    ];
    expect(classifyVisit(rows, BEDMINSTER, LATER)).toMatchObject({
      kind: 'arrival',
      arrival: '15:51',
      pool: false,
      scheduleTimes: true,
    });
  });

  it('keeps a day after a night at the resort a stay when he goes out and comes back', () => {
    const rows = [
      row('2025-06-07', '10:00:00', 'The President departs Bedminster, New Jersey, en route to East Rutherford', BEDMINSTER, SCHEDULE),
      row('2025-06-07', '19:00:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
    ];
    expect(classifyVisit(rows, BEDMINSTER, LATER, true).kind).toBe('stay');
    // Without the night there, it is an evening arrival.
    expect(classifyVisit(rows, BEDMINSTER, LATER).kind).toBe('arrival');
  });
});

describe('deriveGolfDays', () => {
  it('never creates a day from forecast, cancelled or untimed rows', () => {
    const rows = [
      // The row that created 2026-08-29: a forecast filed under the wrong club.
      row('2026-08-29', '10:00:00', 'TBD: The President arrives Sterling, Virginia', BEDMINSTER, SCHEDULE),
      row('2026-08-30', '10:00:00', `CANCELLED: The President arrives at ${DC_CLUB}`, DC_CLUB, SCHEDULE),
      row('2026-08-31', null, `The President arrives at ${DC_CLUB}`, DC_CLUB, SCHEDULE),
    ];
    expect(deriveGolfDays(rows, LATER).size).toBe(0);
  });

  it('never creates a future day, nor today from the published schedule', () => {
    const now: EtMoment = { date: '2026-08-04', time: '12:00:00' };
    const rows = [
      row('2026-08-05', '09:00:00', `The President arrives at ${DC_CLUB}`, DC_CLUB, SCHEDULE),
      row('2026-08-04', '08:00:00', 'The President participates in Executive Time', BEDMINSTER, SCHEDULE),
    ];
    expect(deriveGolfDays(rows, now).size).toBe(0);
    // Once the pool logs an arrival, today counts.
    rows.push(row('2026-08-04', '11:00:00', `The President arrives at ${DC_CLUB}`, DC_CLUB));
    expect(deriveGolfDays(rows, now).get('2026-08-04')?.location).toBe(GolfLocation.WASHINGTON_DC);
  });

  it('labels a day from the club it was logged at, never another stop', () => {
    const rows = [
      row('2026-01-04', '09:20:00', 'The President departs Mar-a-Lago for his golf club', 'Mar-a-Lago'),
      ...visit('2026-01-04', WPB, '09:35:00', '13:30:00'),
      row('2026-01-04', '21:19:00', 'The President arrives at The White House', 'The White House'),
    ];
    expect(deriveGolfDays(rows, LATER).get('2026-01-04')).toMatchObject({
      venue: WPB,
      location: GolfLocation.WEST_PALM,
    });
  });

  it('finds a club visit filed under the White House', () => {
    const rows = [
      row('2026-04-05', '09:19:00', `The President departs the White House for ${DC_CLUB}`, 'The White House'),
      row('2026-04-05', '10:02:00', `The President arrives at ${DC_CLUB} via a slow drive around Memorial Circle`, 'The White House'),
      row('2026-04-05', '11:40:00', `The President departs ${DC_CLUB} for the White House`, 'The White House'),
    ];
    expect(deriveGolfDays(rows, LATER).get('2026-04-05')).toMatchObject({
      location: GolfLocation.WASHINGTON_DC,
      evidence: { kind: 'short', arrival: '10:02', departure: '11:40' },
    });
  });

  it('maps East Potomac Golf Links and the Los Angeles club', () => {
    const rows = [...visit('2026-05-01', EAST_POTOMAC), ...visit('2026-08-05', LA_CLUB, '15:00:00', '19:00:00')];
    const days = deriveGolfDays(rows, LATER);
    expect(days.get('2026-05-01')?.location).toBe(GolfLocation.WASHINGTON_DC);
    expect(days.get('2026-08-05')?.location).toBe(GolfLocation.LOS_ANGELES);
  });

  it('prefers a Trump club over a public course when the visits are alike', () => {
    // 2026-06-28: East Potomac 9:04-10:56 AM, then the Trump club 11:41 AM-1:19 PM.
    const rows = [...visit('2026-06-28', EAST_POTOMAC, '09:04:00', '10:56:00'), ...visit('2026-06-28', DC_CLUB, '11:41:00', '13:19:00')];
    expect(deriveGolfDays(rows, LATER).get('2026-06-28')?.venue).toBe(DC_CLUB);
  });

  it('leaves an unknown golf venue unlabelled instead of borrowing another location', () => {
    const rows = [
      row('2026-03-01', '08:30:00', 'The President departs The White House', 'The White House'),
      ...visit('2026-03-01', 'Some New Golf Club'),
    ];
    expect(deriveGolfDays(rows, LATER).get('2026-03-01')).toMatchObject({
      venue: 'Some New Golf Club',
      location: null,
    });
  });

  it('skips days before the start date', () => {
    expect(deriveGolfDays(visit('2025-01-19', WPB), LATER, '2025-01-20').size).toBe(0);
  });
  it('needs more than a planned event at the club', () => {
    // 2026-10-11: the advance schedule's lunch at the Virginia club; the
    // travel there was never timed and the pool logged nothing.
    const rows = [
      row('2026-10-11', null, 'TBD: The President arrives Sterling, Virginia', DC_CLUB, SCHEDULE),
      row('2026-10-11', '00:07:00', 'White House Press Office: Travel/Photo lid called', 'The White House'),
      row('2026-10-11', '13:30:00', 'The President participates in a Maga Inc. Lunch', DC_CLUB, SCHEDULE),
    ];
    expect(deriveGolfDays(rows, LATER).size).toBe(0);
  });

  it('keeps a past day the White House schedule times, and says so', () => {
    // 2025-05-26: Arlington, then the Virginia club, from the schedule alone.
    const rows = [
      row('2025-05-26', '12:40:00', 'The President arrives Trump National Golf Club D.C.', DC_CLUB, SCHEDULE),
      row('2025-05-26', '17:00:00', 'The President departs Trump National Golf Club D.C. en route to the White House', DC_CLUB, SCHEDULE),
    ];
    expect(deriveGolfDays(rows, LATER).get('2025-05-26')?.evidence).toMatchObject({
      kind: 'daytime',
      pool: false,
      scheduleTimes: true,
    });
  });

  it('does not say yes today from a lid filed before he arrives', () => {
    const rows = [
      row('2026-06-05', '20:48:01', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
      row('2026-06-05', '21:00:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
    ];
    expect(deriveGolfDays(rows, { date: '2026-06-05', time: '20:55:00' }).size).toBe(0);
    // Once the pool logs the arrival, the day is an evening arrival (not counted).
    expect(deriveGolfDays(rows, { date: '2026-06-05', time: '21:05:00' }).get('2026-06-05')?.evidence.kind).toBe('arrival');
    // 2025-04-26: the arrival is on the schedule, hidden until the day is over.
    const scheduled = [
      row('2025-04-26', '16:35:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
      row('2025-04-26', '17:40:00', `The President and The First Lady arrive ${BEDMINSTER}`, BEDMINSTER, SCHEDULE),
    ];
    expect(deriveGolfDays(scheduled, { date: '2025-04-26', time: '23:59:59' }).size).toBe(0);
    expect(deriveGolfDays(scheduled, LATER).get('2025-04-26')?.evidence.kind).toBe('arrival');
  });

  it('counts a day at a club resort after a night there, even if only a lid is logged', () => {
    // 2026-09-04 arrival at Bedminster, then two days with only lids and call times.
    const rows = [
      row('2026-09-04', '18:10:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
      row('2026-09-05', '11:49:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
      row('2026-09-06', '09:36:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
      row('2026-09-06', '12:00:00', 'Out-of-Town Travel Pool Call Time', BEDMINSTER, SCHEDULE),
    ];
    const days = deriveGolfDays(rows, LATER);
    expect(days.get('2026-09-05')?.evidence.kind).toBe('stay');
    expect(days.get('2026-09-06')?.evidence.kind).toBe('stay');
    // On the day itself, from the first row logged there.
    expect(deriveGolfDays(rows, { date: '2026-09-05', time: '12:00:00' }).get('2026-09-05')?.evidence.kind).toBe('stay');
    // Without the night there, a lid is not enough.
    expect(deriveGolfDays(rows.slice(1), LATER).size).toBe(0);
  });

  it('follows a late-night return to the resort into the next day', () => {
    const rows = [
      row('2025-06-07', '20:45:00', 'The President departs Bedminster, New Jersey, en route to Prudential Center', BEDMINSTER, SCHEDULE),
      row('2025-06-08', '02:15:00', 'The President arrives Bedminster, New Jersey [1:44 AM Actual]', BEDMINSTER),
      row('2025-06-09', '10:00:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
    ];
    expect(deriveGolfDays(rows, LATER).get('2025-06-09')?.evidence.kind).toBe('stay');
  });

  it('leaves the small hours to the evening before', () => {
    // A dinner at the Los Angeles club that ends at 9:35 PM local time, 00:35 ET.
    const la = [
      row('2026-08-04', '20:06:00', `The President arrives at ${LA_CLUB} [5:06 PM Local]`, LA_CLUB),
      row('2026-08-05', '00:35:00', `The President departs ${LA_CLUB} [9:35 PM Local]`, LA_CLUB),
    ];
    expect(deriveGolfDays(la, LATER).get('2026-08-04')?.evidence.kind).toBe('evening');
    expect(deriveGolfDays(la, LATER).has('2026-08-05')).toBe(false);
    expect(deriveGolfDays(la, { date: '2026-08-05', time: '00:40:00' }).has('2026-08-05')).toBe(false);
    // A dinner at the Virginia club that ends after midnight.
    const dc = visit('2026-12-01', DC_CLUB, '19:00:00', '23:59:00');
    dc[1] = row('2026-12-02', '00:20:00', `The President departs ${DC_CLUB} for the White House`, DC_CLUB);
    expect(deriveGolfDays(dc, LATER).get('2026-12-01')?.evidence.kind).toBe('evening');
    expect(deriveGolfDays(dc, LATER).has('2026-12-02')).toBe(false);
    // An evening at Bedminster that ends after midnight, back to Washington.
    const nj = [
      row('2026-07-10', '18:00:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
      row('2026-07-11', '00:20:00', `The President departs ${BEDMINSTER} en route to Morristown Municipal Airport`, BEDMINSTER),
    ];
    expect(deriveGolfDays(nj, LATER).has('2026-07-11')).toBe(false);
  });

  it('sees him leave a resort when the pool first logs him at the airport', () => {
    // 2026-09-04 to 09-07 at Bedminster, back to the White House on 09-07
    // with nothing logged at the club, and a lid filed there on 09-08.
    const rows = [
      row('2026-09-04', '18:10:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
      row('2026-09-05', '11:49:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
      row('2026-09-06', '09:36:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
      row('2026-09-07', '08:00:00', 'The President participates in Executive Time', BEDMINSTER, SCHEDULE),
      row('2026-09-07', '12:00:00', 'Out-of-Town Pool Call Time', BEDMINSTER, SCHEDULE),
      row('2026-09-07', '16:24:00', 'The President arrives at Morristown Municipal Airport', 'Morristown Municipal Airport'),
      row('2026-09-07', '16:40:00', 'The President departs Morristown Municipal Airport for Joint Base Andrews', 'Morristown Municipal Airport'),
      row('2026-09-07', '17:51:00', 'The President arrives at The White House', 'The White House'),
      row('2026-09-08', '18:00:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
    ];
    const days = deriveGolfDays(rows, LATER);
    expect(days.get('2026-09-07')?.evidence.kind).toBe('stay');
    expect(days.has('2026-09-08')).toBe(false);
    expect(deriveGolfDays(rows, { date: '2026-09-08', time: '18:30:00' }).has('2026-09-08')).toBe(false);
  });

  it('takes a departure for the resort as reaching it', () => {
    // 2025-06-20: the pool logged him leaving Morristown for Bedminster at
    // 3:51 PM; the schedule says only that he arrived sometime after.
    const rows = [
      row('2025-06-20', '15:10:00', 'The President arrives Bedminster, NJ [Actual: Sometime after 3:51 PM. No pool arrival time]', BEDMINSTER, SCHEDULE),
      row('2025-06-20', '15:22:00', 'The President arrives at Morristown Municipal Airport', 'Morristown Municipal Airport'),
      row('2025-06-20', '15:51:00', 'The President departs Morristown Municipal Airport for Bedminster, NJ', 'Morristown Municipal Airport'),
      row('2025-06-21', '13:20:00', 'Out-of-Town Travel Pool Call Time', BEDMINSTER, SCHEDULE),
    ];
    const days = deriveGolfDays(rows, LATER);
    expect(days.get('2025-06-20')?.evidence).toMatchObject({ kind: 'arrival', arrival: '15:51', pool: false });
    expect(days.get('2025-06-21')?.evidence.kind).toBe('stay');
    // A departure only planned on the schedule may not have happened that day.
    const planned = [
      row('2026-07-17', '18:00:00', 'The President departs the White House en route Bedminster, NJ', 'The White House', SCHEDULE),
      row('2026-07-18', '19:00:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
    ];
    expect(deriveGolfDays(planned, LATER).get('2026-07-18')?.evidence.kind).toBe('arrival');
  });

  it('does not take a leg the schedule planned for later than he flew it as his last move', () => {
    // On 2026-04-11 he left the White House 64 minutes before the 6 PM the
    // schedule planned, and reached Miami 83 minutes early. Here he reaches
    // Bedminster before the schedule's planned Morristown legs.
    const MMU = 'Morristown Municipal Airport';
    const rows = [
      row('2027-06-04', '16:39:00', 'The President departs the White House for Joint Base Andrews', 'South Lawn'),
      row('2027-06-04', '17:41:00', `The President arrives at ${MMU}`, MMU),
      row('2027-06-04', '17:55:00', `The President departs ${MMU} for ${BEDMINSTER}`, MMU),
      row('2027-06-04', '18:00:00', 'The President departs the White House en route Joint Base Andrews', 'The White House', SCHEDULE),
      row('2027-06-04', '18:14:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
      row('2027-06-04', '18:50:00', `The President arrives ${MMU}`, MMU, SCHEDULE),
      row('2027-06-05', '10:02:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
    ];
    expect(deriveGolfDays(rows, LATER).get('2027-06-05')?.evidence.kind).toBe('stay');
    // As on 2026-04-11, the schedule may file a leg under where it is headed.
    const filedAhead = [
      ...rows.slice(0, -2),
      row('2027-06-04', '19:00:00', `The President departs ${MMU} en route Bedminster, NJ`, BEDMINSTER, SCHEDULE),
      rows[rows.length - 1],
    ];
    expect(deriveGolfDays(filedAhead, LATER).get('2027-06-05')?.evidence.kind).toBe('stay');
    // A planned leg the pool did not log, from somewhere else, still counts
    // once the day is over.
    const unlogged = [
      row('2027-06-11', '16:40:00', `The President departs ${MMU} for ${BEDMINSTER}`, MMU),
      row('2027-06-11', '17:00:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
      row('2027-06-11', '17:45:00', 'The President departs Bedminster, NJ en route Trump Tower', BEDMINSTER, SCHEDULE),
      row('2027-06-11', '18:20:00', 'The President arrives Trump Tower', 'Trump Tower', SCHEDULE),
      row('2027-06-12', '10:02:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
    ];
    expect(deriveGolfDays(unlogged, LATER).has('2027-06-12')).toBe(false);
  });

  it('does not take an overnight flight for the resort as a night there', () => {
    // The pool's wording of 2025-07-25 ("for Turnberry, Scotland") on an
    // overnight flight like that of 2026-09-11: he lands at Prestwick the next
    // morning and reaches the resort at 3:34 PM local time.
    const rows = [
      row('2027-07-23', '21:20:00', 'The President departs Joint Base Andrews for Turnberry, Scotland', 'Joint Base Andrews'),
      row('2027-07-24', '03:26:00', 'The President arrives at Glasgow Prestwick Airport, Scotland, United Kingdom [8:26 AM Local]', 'Glasgow Prestwick Airport, Glasgow, Scotland, United Kingdom'),
      row('2027-07-24', '07:00:00', 'White House Press Office: Lunch lid until 1:30 PM [12:00 PM Local]', TURNBERRY),
      row('2027-07-24', '10:34:00', 'The President arrives at Trump Turnberry [3:34 PM Local]', TURNBERRY),
    ];
    expect(deriveGolfDays(rows, LATER).get('2027-07-24')?.evidence).toMatchObject({ kind: 'arrival', arrival: '10:34' });
    expect(deriveGolfDays(rows, { date: '2027-07-24', time: '07:05:00' }).has('2027-07-24')).toBe(false);
    // An airport named for the resort's town.
    const aberdeen = 'Trump International Golf Links Aberdeen';
    const airport = [
      row('2027-07-23', '21:20:00', 'The President departs Joint Base Andrews for Aberdeen International Airport', 'Joint Base Andrews'),
      row('2027-07-24', '05:40:00', 'The President arrives at Aberdeen International Airport [10:40 AM Local]', 'Aberdeen International Airport'),
      row('2027-07-24', '11:05:00', `The President arrives at ${aberdeen} [4:05 PM Local]`, aberdeen),
    ];
    expect(deriveGolfDays(airport, LATER).get('2027-07-24')?.evidence.kind).toBe('arrival');
    // A short hop to the resort with no arrival logged still reaches it, even
    // when the pool next logs him at the airport the following afternoon.
    const hop = [
      row('2025-07-11', '21:05:00', 'The President and the First Lady depart Newark Liberty International Airport for Bedminster, NJ', 'Newark Liberty International Airport'),
      row('2025-07-12', '11:00:00', 'White House Press Office: Travel/Photo lid called', BEDMINSTER),
      row('2025-07-12', '16:43:00', 'The President arrives at Morristown Municipal Airport', 'Morristown Municipal Airport'),
    ];
    expect(deriveGolfDays(hop, LATER).get('2025-07-12')?.evidence.kind).toBe('stay');
  });

  it('takes a short hop to a resort as reaching it, whenever his next move comes', () => {
    // The rows of 2025-07-11: the schedule's arrival "sometime after" the
    // pool's departure from Newark, both at 9:05 PM. Had he left early the
    // next morning, the Morristown airport arrival within 12 hours would not
    // undo the night: a drive from Newark is not an overnight flight.
    const night = [
      row('2025-07-11', '20:45:00', 'The President and The First Lady arrive Bedminster, NJ [Actual sometime after 9:05 PM]', BEDMINSTER, SCHEDULE),
      row('2025-07-11', '21:05:00', 'The President and the First Lady depart Newark Liberty International Airport for Bedminster, NJ', 'Newark Liberty International Airport'),
      row('2025-07-12', '07:30:00', 'Out-of-Town Travel Pool Call Time', BEDMINSTER, SCHEDULE),
      row('2025-07-12', '08:40:00', 'The President arrives at Morristown Municipal Airport', 'Morristown Municipal Airport'),
    ];
    expect(deriveGolfDays(night, LATER).get('2025-07-12')?.evidence.kind).toBe('stay');
    // Back from an event after midnight, and off from Morristown at midday.
    const late = [
      row('2027-06-05', '19:10:00', `The President departs ${BEDMINSTER} en route to Prudential Center, Newark, NJ`, BEDMINSTER),
      row('2027-06-05', '19:40:00', 'The President arrives at Prudential Center', 'Prudential Center, Newark, NJ'),
      row('2027-06-06', '00:40:00', 'The President departs Prudential Center, Newark, NJ en route to Trump National Golf Club Bedminster', 'Prudential Center, Newark, NJ'),
      row('2027-06-06', '00:41:00', 'White House Press Office: Travel/Photo lid called for June 5, 2027', BEDMINSTER),
      row('2027-06-06', '12:15:00', 'The President arrives at Morristown Municipal Airport', 'Morristown Municipal Airport'),
    ];
    for (const now of [{ date: '2027-06-06', time: '00:45:00' }, { date: '2027-06-06', time: '12:20:00' }, LATER]) {
      expect(deriveGolfDays(late, now).get('2027-06-06')?.evidence.kind).toBe('stay');
    }
  });

  it('does not take a long flight as a night at the resort until it could have landed', () => {
    // Today, with the flight in the air, nothing after the departure is
    // logged yet: a lid filed at the resort ahead of him, or a row that
    // reaches the feed before the landing does, is not a night there.
    const departure = row('2027-07-23', '21:20:00', 'The President departs Joint Base Andrews for Turnberry, Scotland', 'Joint Base Andrews');
    const lid = row('2027-07-24', '01:10:00', 'White House Press Office: Travel/Photo lid called for July 23, 2027', TURNBERRY);
    expect(deriveGolfDays([departure, lid], { date: '2027-07-24', time: '01:15:00' }).has('2027-07-24')).toBe(false);
    const lunchLid = row('2027-07-24', '07:00:00', 'White House Press Office: Lunch lid until 1:30 PM [12:00 PM Local]', TURNBERRY);
    expect(deriveGolfDays([departure, lunchLid], { date: '2027-07-24', time: '07:05:00' }).has('2027-07-24')).toBe(false);
    // Once more than 12 hours have passed with nothing logged after it, the
    // flight has landed: the morning lid filed at the resort (9:05 AM local,
    // as on 2025-07-26) is a day that began there, live and once it is over.
    const morningLid = row('2027-07-24', '04:05:00', 'White House Press Office: Travel/Photo lid called [9:05 AM Local]', TURNBERRY);
    expect(deriveGolfDays([departure, morningLid], { date: '2027-07-24', time: '09:19:00' }).has('2027-07-24')).toBe(false);
    for (const now of [{ date: '2027-07-24', time: '09:21:00' }, LATER]) {
      expect(deriveGolfDays([departure, morningLid], now).get('2027-07-24')?.evidence.kind).toBe('stay');
    }
    // The wait counts the days since the departure: the next morning of the
    // stay is his too, with the landing still not logged.
    const nextLid = row('2027-07-25', '04:00:00', 'White House Press Office: Travel/Photo lid called [9:00 AM Local]', TURNBERRY);
    expect(
      deriveGolfDays([departure, morningLid, nextLid], { date: '2027-07-25', time: '04:10:00' }).get('2027-07-25')?.evidence.kind
    ).toBe('stay');
    // With the landing never logged, his arrival at the resort itself within
    // 12 hours shows he was still on his way, not that he was there.
    const arrival = row('2027-07-24', '10:34:00', 'The President arrives at Trump Turnberry [3:34 PM Local]', TURNBERRY);
    const unlanded = [row('2027-07-23', '23:30:00', 'The President departs Joint Base Andrews for Turnberry, Scotland', 'Joint Base Andrews'), lunchLid, arrival];
    expect(deriveGolfDays(unlanded, LATER).get('2027-07-24')?.evidence).toMatchObject({ kind: 'arrival', arrival: '10:34' });
    // A short hop does not wait: back at Bedminster by night, a lid logged
    // there after midnight makes the new day his.
    const hop = [
      row('2025-07-11', '21:05:00', 'The President and the First Lady depart Newark Liberty International Airport for Bedminster, NJ', 'Newark Liberty International Airport'),
      row('2025-07-12', '00:20:00', 'White House Press Office: Travel/Photo lid called for July 11, 2025', BEDMINSTER),
    ];
    expect(deriveGolfDays(hop, { date: '2025-07-12', time: '00:30:00' }).get('2025-07-12')?.evidence.kind).toBe('stay');
  });

  it('counts only rows about him, not about others at the club', () => {
    const rows = [
      row('2026-03-14', '10:00:00', `The Vice President arrives at ${DC_CLUB}`, DC_CLUB),
      row('2026-03-14', '11:00:00', 'Karoline Leavitt briefs reporters', DC_CLUB),
      row('2026-03-14', '12:00:00', '', DC_CLUB),
      row('2026-03-14', '14:00:00', `The Vice President departs ${DC_CLUB}`, DC_CLUB),
    ];
    expect(deriveGolfDays(rows, LATER).size).toBe(0);
    // A row that names him is about him.
    rows.push(row('2026-03-14', '15:00:00', 'Trace Gallagher interviews President Trump', DC_CLUB));
    expect(deriveGolfDays(rows, LATER).has('2026-03-14')).toBe(true);
  });

  it('takes a row with him as its object as about him', () => {
    const rows = [
      row('2026-07-10', '18:00:00', `The President arrives at ${BEDMINSTER}`, BEDMINSTER),
      row('2026-07-11', '10:30:00', 'Sean Hannity interviews The President on the telephone', BEDMINSTER),
    ];
    expect(isPresenceRow(rows[1])).toBe(true);
    expect(deriveGolfDays(rows, { date: '2026-07-11', time: '11:00:00' }).get('2026-07-11')?.evidence).toMatchObject({
      kind: 'stay',
      pool: true,
    });
    const interview = row(
      '2026-03-14',
      '11:00:00',
      'Maria Bartiromo of Fox News conducts a sit-down interview with the President at the club',
      WPB
    );
    expect(deriveGolfDays([interview], { date: '2026-03-14', time: '12:00:00' }).has('2026-03-14')).toBe(true);
  });

  it('does not take his son, the Vice President or another president for him', () => {
    const jr = row('2026-07-11', '19:00:00', 'Donald Trump Jr. hosts a fundraiser for House candidates', BEDMINSTER);
    expect(isPresenceRow(jr)).toBe(false);
    expect(deriveGolfDays([jr], LATER).has('2026-07-11')).toBe(false);
    const about = (details: string): boolean => isPresenceRow(row('2026-03-14', '10:00:00', details, DC_CLUB));
    expect(about('Donald Trump, Jr. hosts a fundraiser for House candidates')).toBe(false);
    expect(about(`The Vice President arrives at ${DC_CLUB}`)).toBe(false);
    expect(about('Reporters speak with the President of the PGA Tour')).toBe(false);
    expect(about('Argentine President Javier Milei plays golf')).toBe(false);
    expect(about(`Guests of the President's family arrive at ${DC_CLUB}`)).toBe(false);
    // A row with him in it is about him.
    expect(about('Donald Trump Jr. introduces President Trump')).toBe(true);
    expect(about('Donald Trump Jr. and the President play golf')).toBe(true);
  });
});
