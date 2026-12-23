import { describe, it, expect } from 'vitest';
import {
  deriveGolfDays,
  DRIVE_MINUTES,
  refileDrives,
  minutesToHhmm,
  type EtMoment,
} from '../utils/calendar';
import { syncGolfDays } from '../utils/sync';
import { buildTrips, nightRegions, regionForLabel } from '../utils/trips';
import { GolfLocation } from '../types';
import { BEDMINSTER, DC_CLUB, LATER, row, SCHEDULE } from './helpers';

const WH = 'The White House';
const leavesWhiteHouse = (date: string, time: string, headed = DC_CLUB) =>
  row(date, time, `The President departs The White House en route to ${headed}`, WH);
const reachesWhiteHouse = (date: string, time: string) =>
  row(date, time, 'The President arrives at The White House', WH);
const arrivesBedminster = (date: string, time: string) =>
  row(date, time, `The President arrives at ${BEDMINSTER}`, BEDMINSTER);
const leavesBedminster = (date: string, time: string) =>
  row(date, time, `The President departs ${BEDMINSTER} en route to The White House`, BEDMINSTER);

/** The rows refileDrives changed, by index. */
const changed = (rows: ReturnType<typeof row>[], now: EtMoment = LATER): number[] => {
  const filed = refileDrives(rows, now);
  return rows.flatMap((r, i) => (filed[i] === r ? [] : [i]));
};

describe('refileDrives', () => {
  it('counts at the Virginia club an arrival filed under Bedminster soon after he left the White House', () => {
    // 2026-10-04, as the calendar had it until Factbase corrected it on 10-28.
    const rows = [
      row('2026-10-04', '08:00:00', 'The President participates in Executive Time', WH, SCHEDULE),
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      arrivesBedminster('2026-10-04', '10:24:00'),
      row(
        '2026-10-04',
        '13:40:00',
        `The President departs ${DC_CLUB} en route to The White House`,
        DC_CLUB
      ),
      reachesWhiteHouse('2026-10-04', '14:18:00'),
    ];
    const filed = refileDrives(rows, LATER);
    expect(filed[2]).toEqual({
      ...rows[2],
      location: DC_CLUB,
      details: `The President arrives at ${DC_CLUB}`,
    });
    expect(changed(rows)).toEqual([2]);
    expect(deriveGolfDays(filed, LATER).get('2026-10-04')).toMatchObject({
      venue: DC_CLUB,
      location: GolfLocation.WASHINGTON_DC,
      evidence: { kind: 'daytime', arrival: '10:24', departure: '13:40' },
    });
    // As filed, the arrival made it a day at Bedminster.
    expect(deriveGolfDays(rows, LATER).get('2026-10-04')?.location).toBe(GolfLocation.BEDMINSTER);
  });

  it('counts at the Virginia club a departure filed under Bedminster soon before he got back, once he is back', () => {
    // 2026-12-05, as Factbase still had it on 12-07.
    const rows = [
      row('2026-12-05', '01:40:00', 'The President arrives at The White House', WH),
      row('2026-12-05', '08:00:01', 'The President participates in Executive Time', WH, SCHEDULE),
      leavesWhiteHouse('2026-12-05', '10:35:00'),
      row('2026-12-05', '11:09:00', `The President arrives at ${DC_CLUB}`, DC_CLUB),
      row(
        '2026-12-05',
        '12:45:00',
        'The President and The First Lady participate in a Christmas Reception',
        WH,
        SCHEDULE
      ),
      leavesBedminster('2026-12-05', '16:45:00'),
      row(
        '2026-12-05',
        '17:00:00',
        'The President participates in a Christmas Reception',
        WH,
        SCHEDULE
      ),
      reachesWhiteHouse('2026-12-05', '17:20:00'),
      row('2026-12-05', '17:23:00', 'White House Press Office: Travel/Photo lid called', WH),
    ];
    // Until his arrival at the White House is logged, nothing shows it was not at Bedminster.
    expect(changed(rows, { date: '2026-12-05', time: '17:19:00' })).toEqual([]);
    expect(changed(rows, { date: '2026-12-05', time: '17:20:00' })).toEqual([5]);
    const filed = refileDrives(rows, LATER);
    expect(filed[5].details).toBe(`The President departs ${DC_CLUB} en route to The White House`);
    expect(deriveGolfDays(filed, LATER).get('2026-12-05')?.evidence).toMatchObject({
      venue: DC_CLUB,
      kind: 'daytime',
      arrival: '11:09',
      departure: '16:45',
      hours: 5.6,
    });
    // As filed, the visit had no departure.
    expect(deriveGolfDays(rows, LATER).get('2026-12-05')?.evidence).toMatchObject({
      venue: DC_CLUB,
      kind: 'short',
      departure: null,
    });
  });

  it('counts a whole visit filed under Bedminster at the Virginia club, not the White House move that names it', () => {
    // 2026-07-26, as the calendar had it until Factbase corrected it on 07-31.
    const rows = [
      leavesWhiteHouse('2026-07-26', '09:07:00', BEDMINSTER),
      arrivesBedminster('2026-07-26', '09:31:00'),
      leavesBedminster('2026-07-26', '15:36:00'),
      reachesWhiteHouse('2026-07-26', '16:13:00'),
    ];
    expect(changed(rows)).toEqual([1, 2]);
    expect(deriveGolfDays(refileDrives(rows, LATER), LATER).get('2026-07-26')).toMatchObject({
      location: GolfLocation.WASHINGTON_DC,
      evidence: { venue: DC_CLUB, kind: 'daytime', arrival: '09:31', departure: '15:36' },
    });
    // Before his departure is logged, the arrival alone is refiled.
    expect(changed(rows, { date: '2026-07-26', time: '12:00:00' })).toEqual([1]);
  });

  it('leaves a real trip to Bedminster alone: the flight legs come between', () => {
    // 2025-09-14: he left Bedminster at 6:19 PM and reached the White House at
    // 8:08 PM, through Morristown and Andrews.
    const rows = [
      row(
        '2025-09-14',
        '17:20:00',
        'The President departs Bedminster, New Jersey, en route the White House [6:19 PM Actual]',
        BEDMINSTER,
        SCHEDULE
      ),
      row(
        '2025-09-14',
        '18:30:00',
        'The President arrives the White House [8:08 PM Actual]',
        'South Lawn',
        SCHEDULE
      ),
      row(
        '2025-09-14',
        '18:35:00',
        'The President arrives at Morristown Municipal Airport',
        'Morristown Municipal Airport'
      ),
      row(
        '2025-09-14',
        '18:56:00',
        'The President departs Morristown Municipal Airport for Joint Base Andrews',
        'Morristown Municipal Airport'
      ),
      row(
        '2025-09-14',
        '19:34:00',
        'The President arrives at Joint Base Andrews',
        'Joint Base Andrews'
      ),
      row(
        '2025-09-14',
        '19:54:00',
        'The President departs Joint Base Andrews for the White House',
        'Joint Base Andrews'
      ),
    ];
    expect(refileDrives(rows, LATER)).toBe(rows);
    // Even with the legs not logged, the trip took far longer.
    expect(refileDrives([rows[0], rows[1]], LATER)).toEqual([rows[0], rows[1]]);
    expect(changed([rows[0], rows[1]])).toEqual([]);
  });

  it(`takes a gap of at most ${DRIVE_MINUTES} minutes`, () => {
    const at = (minutes: number) => `${minutesToHhmm(minutes)}:00`;
    const out = (gap: number) => [
      leavesWhiteHouse('2026-10-04', at(600)),
      arrivesBedminster('2026-10-04', at(600 + gap)),
    ];
    const back = (gap: number) => [
      leavesBedminster('2026-10-04', at(900)),
      reachesWhiteHouse('2026-10-04', at(900 + gap)),
    ];
    expect(changed(out(DRIVE_MINUTES))).toEqual([1]);
    expect(changed(out(DRIVE_MINUTES + 1))).toEqual([]);
    expect(changed(back(DRIVE_MINUTES))).toEqual([0]);
    expect(changed(back(DRIVE_MINUTES + 1))).toEqual([]);
    // Nor one logged at the same minute.
    expect(changed(out(0))).toEqual([]);
  });

  it('takes only moves the press pool timed', () => {
    // The White House's schedule plans moves; on 2025-08-03 it had him back
    // at the White House at 6:40 PM, before he left Bedminster at 7:31 PM.
    const planned = [
      leavesBedminster('2026-10-04', '14:20:00'),
      row('2026-10-04', '14:50:00', 'The President arrives at The White House', WH, SCHEDULE),
    ];
    expect(changed(planned)).toEqual([]);
    const plannedDeparture = [
      row(
        '2026-10-04',
        '09:48:00',
        `The President departs The White House en route to ${DC_CLUB}`,
        WH,
        SCHEDULE
      ),
      arrivesBedminster('2026-10-04', '10:24:00'),
    ];
    expect(changed(plannedDeparture)).toEqual([]);
    // A schedule row with the actual time noted is the pool's time.
    const noted = [
      leavesBedminster('2026-10-04', '14:20:00'),
      row(
        '2026-10-04',
        '14:30:00',
        'The President arrives the White House [2:52 PM Actual]',
        'South Lawn',
        SCHEDULE
      ),
    ];
    expect(changed(noted)).toEqual([0]);
    // And its actual time is the one used: planned 30 minutes apart, these
    // moves came an hour apart.
    const late = [
      row(
        '2026-10-04',
        '14:00:00',
        `The President departs ${BEDMINSTER} [2:20 PM Actual]`,
        BEDMINSTER,
        SCHEDULE
      ),
      row(
        '2026-10-04',
        '14:30:00',
        'The President arrives the White House [3:20 PM Actual]',
        'South Lawn',
        SCHEDULE
      ),
    ];
    expect(changed(late)).toEqual([]);
  });

  it('needs the White House move to be the one next to it, the other way', () => {
    // Moves between: a flight from Andrews.
    const viaAndrews = [
      leavesWhiteHouse('2026-10-04', '09:00:00', 'Joint Base Andrews'),
      row(
        '2026-10-04',
        '09:15:00',
        'The President arrives at Joint Base Andrews',
        'Joint Base Andrews'
      ),
      row(
        '2026-10-04',
        '09:20:00',
        'The President departs Joint Base Andrews for Bedminster, NJ',
        'Joint Base Andrews'
      ),
      arrivesBedminster('2026-10-04', '09:45:00'),
    ];
    expect(changed(viaAndrews)).toEqual([]);
    // A flight that ends at the White House is not a move at the White House.
    const fromAndrews = [
      row(
        '2026-10-04',
        '09:48:00',
        'The President departs Joint Base Andrews for the White House',
        'Joint Base Andrews'
      ),
      arrivesBedminster('2026-10-04', '10:24:00'),
    ];
    expect(changed(fromAndrews)).toEqual([]);
    // He arrived at the White House before arriving at the club: no trip between.
    const wrongWay = [
      reachesWhiteHouse('2026-10-04', '09:48:00'),
      arrivesBedminster('2026-10-04', '10:24:00'),
    ];
    expect(changed(wrongWay)).toEqual([]);
    // A departure looks forward, not back.
    const before = [
      reachesWhiteHouse('2026-10-04', '14:00:00'),
      leavesBedminster('2026-10-04', '14:20:00'),
    ];
    expect(changed(before)).toEqual([]);
  });

  it('looks past a move logged twice', () => {
    const rows = [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      arrivesBedminster('2026-10-04', '10:24:00'),
      row(
        '2026-10-04',
        '10:25:00',
        'The President arrives at Trump National Golf Club Bedminster for golf',
        BEDMINSTER
      ),
      leavesBedminster('2026-10-04', '14:20:00'),
      leavesBedminster('2026-10-04', '14:21:00'),
      reachesWhiteHouse('2026-10-04', '14:52:00'),
    ];
    expect(changed(rows)).toEqual([1, 2, 3, 4]);
    expect(refileDrives(rows, LATER)[2].details).toBe(
      `The President arrives at ${DC_CLUB} for golf`
    );
  });

  it('refiles a row filed under Bedminster that names the Virginia club, but not one that names another place', () => {
    const named = [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row('2026-10-04', '10:24:00', `The President arrives at ${DC_CLUB}`, BEDMINSTER),
    ];
    expect(refileDrives(named, LATER)[1]).toEqual({ ...named[1], location: DC_CLUB });
    const elsewhere = [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row(
        '2026-10-04',
        '10:24:00',
        'The President arrives at Morristown Municipal Airport',
        BEDMINSTER
      ),
    ];
    expect(changed(elsewhere)).toEqual([]);
  });

  it('leaves alone a row that logs both an arrival and a departure', () => {
    const rows = [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row(
        '2026-10-04',
        '10:24:00',
        `The President arrives at ${BEDMINSTER} and departs for the first tee`,
        BEDMINSTER
      ),
    ];
    expect(changed(rows)).toEqual([]);
  });

  it('looks across midnight', () => {
    const rows = [
      leavesBedminster('2026-10-04', '23:40:00'),
      reachesWhiteHouse('2026-10-05', '00:15:00'),
    ];
    expect(changed(rows)).toEqual([0]);
  });

  it('changes nothing on a second pass, and returns the rows as given when there is nothing to refile', () => {
    const rows = [
      leavesWhiteHouse('2026-07-26', '09:07:00', BEDMINSTER),
      arrivesBedminster('2026-07-26', '09:31:00'),
      leavesBedminster('2026-07-26', '15:36:00'),
      reachesWhiteHouse('2026-07-26', '16:13:00'),
    ];
    const filed = refileDrives(rows, LATER);
    expect(refileDrives(filed, LATER)).toBe(filed);
    const plain = [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row('2026-10-04', '10:24:00', `The President arrives at ${DC_CLUB}`, DC_CLUB),
    ];
    expect(refileDrives(plain, LATER)).toBe(plain);
  });

  it('keeps the rest of the row when it renames Bedminster', () => {
    // The text after the club's name can be what says he played golf.
    const rows = [
      leavesWhiteHouse('2026-10-04', '14:30:00'),
      row(
        '2026-10-04',
        '15:05:00',
        `The President arrives at ${BEDMINSTER} and plays golf with Senator Lindsey Graham`,
        BEDMINSTER
      ),
      row(
        '2026-10-04',
        '18:20:00',
        'The President departs Bedminster, New Jersey, after golf with Senator Lindsey Graham en route to The White House',
        BEDMINSTER
      ),
      reachesWhiteHouse('2026-10-04', '18:55:00'),
    ];
    const filed = refileDrives(rows, LATER);
    expect(filed[1].details).toBe(
      `The President arrives at ${DC_CLUB} and plays golf with Senator Lindsey Graham`
    );
    expect(filed[2].details).toBe(
      `The President departs ${DC_CLUB}, after golf with Senator Lindsey Graham en route to The White House`
    );
    expect(deriveGolfDays(filed, LATER).get('2026-10-04')?.evidence).toMatchObject({
      venue: DC_CLUB,
      golfLogged: true,
    });
  });

  it('renames Bedminster each way the calendar names it', () => {
    for (const [named, renamed] of [
      [BEDMINSTER, DC_CLUB],
      ['Bedminster, NJ', DC_CLUB],
      ['Bedminster, New Jersey', DC_CLUB],
      ['Bedminster, NJ,', `${DC_CLUB},`],
      ['Bedminster, New Jersey,', `${DC_CLUB},`],
    ]) {
      const rows = [
        leavesWhiteHouse('2026-10-04', '09:48:00'),
        row('2026-10-04', '10:24:00', `The President arrives at ${named} for golf`, BEDMINSTER),
      ];
      expect(refileDrives(rows, LATER)[1].details, named).toBe(
        `The President arrives at ${renamed} for golf`
      );
    }
  });

  it('refiles a row that names the Virginia club the way the calendar has named it, also after "the" or "in"', () => {
    for (const place of [
      `${DC_CLUB} and plays golf with Senator Lindsey Graham`,
      'Trump National Golf Club Washington, D.C.',
      'Trump National Golf Club Washington, D.C., and plays golf with Senator Lindsey Graham',
      'Trump National Golf Club D.C.',
      'Trump National Golf Club',
      'the Trump National Golf Club Washington DC',
      'his golf club',
      'his golf club in Potomac Falls, VA',
      'Sterling, Virginia',
      `${DC_CLUB} in Loudoun County, Virginia`,
    ]) {
      const rows = [
        leavesWhiteHouse('2026-10-04', '09:48:00'),
        row('2026-10-04', '10:24:00', `The President arrives at ${place}`, BEDMINSTER),
      ];
      expect(refileDrives(rows, LATER)[1], place).toEqual({ ...rows[1], location: DC_CLUB });
    }
    const inSterling = [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row('2026-10-04', '10:24:00', 'The President arrives in Sterling, Virginia', BEDMINSTER),
    ];
    expect(refileDrives(inSterling, LATER)[1]).toEqual({ ...inSterling[1], location: DC_CLUB });
    for (const details of [
      'The President departs Trump National Golf Club Washington, D.C. en route to The White House',
      'The President departs Trump National Golf Club Washington DC via motorcade en route to The White House',
      'The President departs Trump National Golf Club Washington, D.C., after golf with Senator Lindsey Graham en route to The White House',
    ]) {
      const departure = [
        row('2026-10-04', '14:20:00', details, BEDMINSTER),
        reachesWhiteHouse('2026-10-04', '14:52:00'),
      ];
      expect(refileDrives(departure, LATER)[0], details).toEqual({
        ...departure[0],
        location: DC_CLUB,
      });
    }
    // Not another club.
    const jupiter = [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row(
        '2026-10-04',
        '10:24:00',
        'The President arrives at Trump National Golf Club Jupiter',
        BEDMINSTER
      ),
    ];
    expect(changed(jupiter)).toEqual([]);
  });

  it('refiles a row that names no place, and a stop whatever it names', () => {
    const after = (details: string) => [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row('2026-10-04', '10:24:00', details, BEDMINSTER),
    ];
    // A stop's place is not read. On 2026-06-28 the pool logged him stopping
    // at East Potomac Golf Links on his way to the Virginia club: left under
    // Bedminster, such a stop would make the day a Bedminster one.
    for (const details of [
      'The President arrives',
      'The President arrives [10:24 AM Actual]',
      // What he came for, how, with whom, from where or that he came back, and no place.
      'The President arrives for golf',
      'The President arrives to play golf',
      'The President arrives with Senator Lindsey Graham',
      'The President arrives via motorcade',
      'The President arrives from The White House',
      'The President arrives back',
      'The President stops at East Potomac Golf Links with Doug Burgum',
      'The President stops by East Potomac Golf Links',
    ]) {
      const rows = after(details);
      expect(refileDrives(rows, LATER)[1], details).toEqual({ ...rows[1], location: DC_CLUB });
    }
    for (const details of [
      'The President departs',
      'The President departs [2:20 PM Actual] en route to The White House',
      'The President departs for The White House',
      'The President departs en route to The White House',
      'The President departs to The White House',
      'The President departs via motorcade en route to The White House',
      'The President departs by motorcade en route to The White House',
      'The President departs aboard Marine One en route to The White House',
      'The President departs with Senator Lindsey Graham en route to The White House',
    ]) {
      const rows = [
        row('2026-10-04', '14:20:00', details, BEDMINSTER),
        reachesWhiteHouse('2026-10-04', '14:52:00'),
      ];
      expect(refileDrives(rows, LATER)[0], details).toEqual({ ...rows[0], location: DC_CLUB });
    }
  });

  it("renames only the place the row names, and all of the club's name there", () => {
    const renamed = (place: string, before = 'The President arrives at ') =>
      refileDrives(
        [
          leavesWhiteHouse('2026-10-04', '09:48:00'),
          row('2026-10-04', '10:24:00', `${before}${place}`, BEDMINSTER),
        ],
        LATER
      )[1].details;
    for (const [place, expected] of [
      ['Trump National Bedminster', DC_CLUB],
      ['Trump National Golf Club at Bedminster', DC_CLUB],
      ['his golf club in Bedminster, NJ', DC_CLUB],
      ['the Trump National Golf Club in Bedminster', `the ${DC_CLUB}`],
      ['Bedminster, N.J., and plays golf', `${DC_CLUB}, and plays golf`],
      ['Bedminster, N.J., for golf', `${DC_CLUB}, for golf`],
      ['Bedminster Township', DC_CLUB],
      ['Bedminster Township, New Jersey', DC_CLUB],
      // A full stop after "NJ" ends the sentence.
      ['Bedminster, NJ. No timeframe was provided.', `${DC_CLUB}. No timeframe was provided.`],
      // The rest of the place goes where it still names New Jersey, so that
      // the night is not read as one there: up to what it goes on to say, and
      // in an arrival, after it too.
      [`${BEDMINSTER} in Bedminster, New Jersey`, DC_CLUB],
      [`${BEDMINSTER} in Bedminster Township`, DC_CLUB],
      [`${BEDMINSTER}, Somerset County, NJ`, DC_CLUB],
      [`${BEDMINSTER}, Bedminster, NJ, and plays golf`, `${DC_CLUB}, and plays golf`],
      [
        `${BEDMINSTER} in Bedminster, New Jersey, where he plays golf`,
        `${DC_CLUB}, where he plays golf`,
      ],
      [`${BEDMINSTER} and plays golf in New Jersey`, DC_CLUB],
    ]) {
      expect(renamed(place), place).toBe(`The President arrives at ${expected}`);
    }
    // Morristown, Newark and New Jersey, which utils/trips.ts also reads as New Jersey, and N.J.
    for (const where of ['near Morristown', 'near Newark', 'in New Jersey', 'in N.J.']) {
      expect(renamed(`${BEDMINSTER} ${where}`), where).toBe(`The President arrives at ${DC_CLUB}`);
    }
    // What comes before the place stays as it is: Bedminster named there, what
    // he came for or did, "back", a note, or "to".
    expect(renamed(BEDMINSTER, `The President, back from ${BEDMINSTER}, arrives at `)).toBe(
      `The President, back from ${BEDMINSTER}, arrives at ${DC_CLUB}`
    );
    for (const before of [
      'The President arrives and plays golf at ',
      'The President arrives back at ',
      'The President arrives for golf at ',
      'The President arrives to play golf at ',
      'The President arrives [10:24 AM Actual] at ',
      'The President arrives to ',
    ]) {
      expect(renamed(BEDMINSTER, before), before).toBe(`${before}${DC_CLUB}`);
    }
    // The place starts after the first "at" (or "in" before a name), not a later one.
    expect(
      renamed('Trump National Golf Club at Bedminster', 'The President arrives for golf at ')
    ).toBe(`The President arrives for golf at ${DC_CLUB}`);
    // A departure keeps what it goes on to say, New Jersey and all: where he
    // left, not where he stayed, is what it says.
    const departed = (details: string) =>
      refileDrives(
        [
          row('2026-10-04', '14:20:00', details, BEDMINSTER),
          reachesWhiteHouse('2026-10-04', '14:52:00'),
        ],
        LATER
      )[0].details;
    expect(
      departed(
        'The President departs Bedminster, New Jersey, after golf with Senator Cory Booker of New Jersey en route to The White House'
      )
    ).toBe(
      `The President departs ${DC_CLUB}, after golf with Senator Cory Booker of New Jersey en route to The White House`
    );
    expect(
      departed(
        `The President departs ${BEDMINSTER} with Senator Cory Booker of New Jersey en route to The White House`
      )
    ).toBe(
      `The President departs ${DC_CLUB} with Senator Cory Booker of New Jersey en route to The White House`
    );
    for (const said of [' following a round of golf', ' via motorcade']) {
      expect(
        departed(
          `The President departs ${BEDMINSTER} in Bedminster, New Jersey${said} en route to The White House`
        ),
        said
      ).toBe(`The President departs ${DC_CLUB}${said} en route to The White House`);
    }
    expect(departed(`The President departs from ${BEDMINSTER} en route to The White House`)).toBe(
      `The President departs from ${DC_CLUB} en route to The White House`
    );
    expect(
      departed(`The President departs [2:20 PM Actual] ${BEDMINSTER} en route to The White House`)
    ).toBe(`The President departs [2:20 PM Actual] ${DC_CLUB} en route to The White House`);
  });

  it('reads the place past a note, what he came for or a "to", and leaves another place alone', () => {
    const arrival = (details: string) => [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row('2026-10-04', '10:24:00', details, BEDMINSTER),
    ];
    const departure = (details: string) => [
      row('2026-10-04', '14:20:00', details, BEDMINSTER),
      reachesWhiteHouse('2026-10-04', '14:52:00'),
    ];
    for (const details of [
      'The President arrives for golf at Trump National Golf Club Jupiter',
      'The President arrives to play golf at Trump National Golf Club Jupiter',
      'The President arrives [10:24 AM Actual] at Joint Base Andrews',
      'The President arrives to Morristown Municipal Airport',
      'The President arrives to The White House',
      'The President arrives to a fundraiser',
      'The President arrives at To Kalon Vineyard',
      // Places as the calendar has named them.
      'The President arrives at Áras an Uachtaráin, Dublin, Ireland [9:10 AM Local]',
      'The President arrives at a a Reception and Dinner with Business Leaders [7:18 PM Local]',
      'The President arrives at his hotel [4:22 PM Local]',
      'The President arrives in Davos, Switzerland [1:57 PM Local]',
      'The President arrives in the Rose Garden',
      'The President arrives near the National Mall to watch the Freedom 250 Grand Prix',
      // And "an", which it has not used.
      'The President arrives at an airfield near Morristown, New Jersey',
    ]) {
      expect(changed(arrival(details)), details).toEqual([]);
    }
    for (const details of [
      'The President departs [2:20 PM Actual] Joint Base Andrews for The White House',
      'The President departs from Morristown Municipal Airport en route to The White House',
      'The President departs To Kalon Vineyard en route to The White House',
    ]) {
      expect(changed(departure(details)), details).toEqual([]);
    }
    for (const details of [
      `The President arrives for golf at ${DC_CLUB}`,
      `The President arrives to ${DC_CLUB}`,
    ]) {
      const rows = arrival(details);
      expect(refileDrives(rows, LATER)[1], details).toEqual({ ...rows[1], location: DC_CLUB });
    }
    const fromClub = departure(`The President departs from ${DC_CLUB} en route to The White House`);
    expect(refileDrives(fromClub, LATER)[0]).toEqual({ ...fromClub[0], location: DC_CLUB });
  });

  it('reads the place after "in" as well as "at" past what he came for or how', () => {
    const arrival = (details: string) => [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row('2026-10-04', '10:24:00', details, BEDMINSTER),
    ];
    for (const [details, renamed] of [
      ['The President arrives back in Bedminster, NJ', `The President arrives back in ${DC_CLUB}`],
      [
        'The President arrives for golf in Bedminster, New Jersey',
        `The President arrives for golf in ${DC_CLUB}`,
      ],
      [
        'The President arrives back in Bedminster, NJ after a stop at East Potomac Golf Links',
        `The President arrives back in ${DC_CLUB} after a stop at East Potomac Golf Links`,
      ],
      // With neither, all of it is the place when it names Bedminster, so "back" goes too.
      ['The President arrives back Bedminster', `The President arrives ${DC_CLUB}`],
    ]) {
      const filed = refileDrives(arrival(details), LATER);
      expect(filed[1], details).toEqual({
        ...arrival(details)[1],
        location: DC_CLUB,
        details: renamed,
      });
      // So the night is not read as one in New Jersey.
      expect(
        nightRegions(filed, '2026-10-04', '2026-10-04', LATER).get('2026-10-04'),
        details
      ).toBe('DC');
    }
    // "in" before a word in lower case does not name a place.
    const inTow = arrival('The President arrives with his family in tow');
    expect(refileDrives(inTow, LATER)[1]).toEqual({ ...inTow[1], location: DC_CLUB });
    for (const details of [
      'The President arrives back in Morristown, NJ',
      'The President arrives via motorcade in Newark, New Jersey',
      'The President arrives to play golf in Jupiter, Florida',
    ]) {
      expect(changed(arrival(details)), details).toEqual([]);
    }
  });

  it('reads the White House move the way it reads the place of any move', () => {
    for (const details of [
      `The President departs from The White House en route to ${DC_CLUB}`,
      `The President departs The White House via motorcade en route to ${DC_CLUB}`,
      `The President departs [9:48 AM Actual] the White House en route to ${DC_CLUB}`,
      `The President departs The White House by motorcade en route to ${DC_CLUB}`,
      `The President departs The White House aboard Marine One en route to ${DC_CLUB}`,
      `The President departs The White House, en route to ${DC_CLUB}`,
    ]) {
      expect(
        changed([
          row('2026-10-04', '09:48:00', details, WH),
          arrivesBedminster('2026-10-04', '10:24:00'),
        ]),
        details
      ).toEqual([1]);
    }
    for (const details of [
      'The President arrives back at The White House',
      'The President arrives to The White House',
      `The President arrives at The White House, returning from ${DC_CLUB}`,
      'The President arrives at The White House, ending the visit',
      'The President arrives at The White House joined by the First Lady',
    ]) {
      expect(
        changed([
          leavesBedminster('2026-10-04', '14:20:00'),
          row('2026-10-04', '14:52:00', details, WH),
        ]),
        details
      ).toEqual([0]);
    }
    // He left from the Ellipse, not the White House (2026-07-15).
    const ellipse = row(
      '2026-10-04',
      '09:48:00',
      'The President departs from the White House at the Ellipse en route to Joint Base Andrews',
      'The Ellipse'
    );
    expect(changed([ellipse, arrivesBedminster('2026-10-04', '10:24:00')])).toEqual([]);
  });

  it('looks past the same move filed, correctly, under the Virginia club', () => {
    const arrivals = [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row('2026-10-04', '10:24:00', `The President arrives at ${DC_CLUB}`, DC_CLUB),
      arrivesBedminster('2026-10-04', '10:24:00'),
    ];
    // In either order.
    expect(changed(arrivals)).toEqual([2]);
    expect(changed([arrivals[0], arrivals[2], arrivals[1]])).toEqual([1]);
    const departures = [
      leavesBedminster('2026-10-04', '14:20:00'),
      row(
        '2026-10-04',
        '14:20:00',
        `The President departs ${DC_CLUB} en route to The White House`,
        DC_CLUB
      ),
      reachesWhiteHouse('2026-10-04', '14:52:00'),
    ];
    expect(changed(departures)).toEqual([0]);
    expect(changed([departures[1], departures[0], departures[2]])).toEqual([1]);
    // But not past a move the other way there: he left the club before this
    // arrival.
    const afterLeaving = [
      leavesWhiteHouse('2026-10-04', '09:00:00'),
      row('2026-10-04', '09:15:00', `The President arrives at ${DC_CLUB}`, DC_CLUB),
      row('2026-10-04', '09:30:00', `The President departs ${DC_CLUB}`, DC_CLUB),
      arrivesBedminster('2026-10-04', '09:45:00'),
    ];
    expect(changed(afterLeaving)).toEqual([]);
  });

  it('looks past a copy of the move that names Bedminster, the Virginia club or no place, and a stop filed under either club before an arrival, but never a White House move', () => {
    // Not past a move that names another place, filed under either club.
    for (const location of [DC_CLUB, BEDMINSTER]) {
      for (const place of ['The White House', 'Joint Base Andrews']) {
        expect(
          changed([
            leavesWhiteHouse('2026-10-04', '09:00:00'),
            row('2026-10-04', '09:20:00', `The President arrives at ${place}`, location),
            arrivesBedminster('2026-10-04', '09:40:00'),
          ]),
          `arrives at ${place}, filed under ${location}`
        ).toEqual([]);
        expect(
          changed([
            leavesBedminster('2026-10-04', '14:20:00'),
            row('2026-10-04', '14:30:00', `The President departs ${place}`, location),
            reachesWhiteHouse('2026-10-04', '14:50:00'),
          ]),
          `departs ${place}, filed under ${location}`
        ).toEqual([]);
      }
    }
    // Past one filed under the Virginia club that names no place, or the club
    // the way the calendar has.
    for (const details of [
      'The President arrives',
      'The President arrives for golf',
      'The President arrives in Sterling, Virginia',
      'The President arrives at Trump National Golf Club Washington, D.C. and plays golf with Senator Lindsey Graham',
      'The President arrives at his golf club in Potomac Falls, VA, returning from Camp David',
      'The President arrives at his golf club, joined by Senator Lindsey Graham',
    ]) {
      expect(
        changed([
          leavesWhiteHouse('2026-10-04', '09:48:00'),
          row('2026-10-04', '10:24:00', details, DC_CLUB),
          arrivesBedminster('2026-10-04', '10:24:00'),
        ]),
        details
      ).toEqual([2]);
    }
    for (const details of [
      'The President departs via motorcade en route to The White House',
      'The President departs his golf club via motorcade en route to The White House',
      'The President departs his golf club by motorcade en route to The White House',
      'The President departs his golf club aboard Marine One en route to The White House',
    ]) {
      expect(
        changed([
          leavesBedminster('2026-10-04', '14:20:00'),
          row('2026-10-04', '14:20:00', details, DC_CLUB),
          reachesWhiteHouse('2026-10-04', '14:52:00'),
        ]),
        details
      ).toEqual([0]);
    }
    // A stop's place is not read, so a stop filed under either club counts as
    // an arrival there: passed over before an arrival, but not after a
    // departure, and one filed under the place it names is not passed over.
    const stopsAt = (location: string) =>
      row('2026-10-04', '10:00:00', 'The President stops at East Potomac Golf Links', location);
    const before = (location: string) =>
      changed([
        leavesWhiteHouse('2026-10-04', '09:48:00'),
        stopsAt(location),
        arrivesBedminster('2026-10-04', '10:24:00'),
      ]);
    expect(before(DC_CLUB)).toEqual([2]);
    expect(before(BEDMINSTER)).toEqual([1, 2]);
    expect(before('East Potomac Golf Links')).toEqual([]);
    for (const location of [DC_CLUB, BEDMINSTER, 'East Potomac Golf Links']) {
      expect(
        changed([
          leavesBedminster('2026-10-04', '09:40:00'),
          stopsAt(location),
          reachesWhiteHouse('2026-10-04', '10:24:00'),
        ]),
        location
      ).toEqual([]);
    }
  });

  it('looks past a copy filed under another place that names Bedminster', () => {
    const rows = [
      leavesWhiteHouse('2026-10-04', '09:48:00'),
      row('2026-10-04', '10:23:00', 'The President arrives Bedminster, NJ', WH),
      row('2026-10-04', '10:24:00', 'The President arrives Bedminster, NJ', BEDMINSTER),
    ];
    expect(changed(rows)).toEqual([2]);
    expect(refileDrives(rows, LATER)[2].details).toBe(`The President arrives ${DC_CLUB}`);
  });
});

describe('the sync and the trips with a Virginia club visit filed under Bedminster', () => {
  // 2026-07-26 as the calendar had it that afternoon and evening (the 3:53 PM
  // and 10:09 PM runs): his arrival at the Virginia club filed under
  // Bedminster, the rest of the day not logged yet. Evaluated at noon, which
  // leaves out the later rows.
  const rows = [
    leavesWhiteHouse('2026-07-26', '09:07:00', BEDMINSTER),
    arrivesBedminster('2026-07-26', '09:31:00'),
    leavesBedminster('2026-07-26', '15:36:00'),
    reachesWhiteHouse('2026-07-26', '16:13:00'),
  ];
  const noon: EtMoment = { date: '2026-07-26', time: '12:00:00' };

  it('labels the day Washington, DC and starts no trip to New Jersey', () => {
    const result = syncGolfDays(rows, {}, noon, '2025-01-20');
    expect(result.events['2026-07-26']).toMatchObject({
      location: GolfLocation.WASHINGTON_DC,
      evidence: { venue: DC_CLUB, arrival: '09:31' },
    });
    const days = Object.entries(result.events).map(([date, e]) => ({
      date,
      region: regionForLabel(e.location),
    }));
    expect(buildTrips(rows, days, noon, '2025-01-20')).toEqual([]);
  });

  it('does not count a night at Bedminster before a real trip there', () => {
    // A trip to Bedminster the next evening: the night of the 26th, with his
    // arrival at the Virginia club the last one logged, was not spent there.
    const next: EtMoment = { date: '2026-07-27', time: '20:00:00' };
    const trip = [
      ...rows.slice(0, 2),
      leavesWhiteHouse('2026-07-27', '17:00:00', 'Joint Base Andrews'),
      row(
        '2026-07-27',
        '18:10:00',
        'The President arrives at Morristown Municipal Airport',
        'Morristown Municipal Airport'
      ),
      arrivesBedminster('2026-07-27', '18:40:00'),
    ];
    const [stay] = buildTrips(trip, [{ date: '2026-07-27', region: 'NJ' }], next, '2025-01-20');
    expect(stay).toMatchObject({ region: 'NJ', start: '2026-07-27', departed: '2026-07-27' });
  });
});
