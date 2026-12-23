// utils/trips.ts
//
// Rebuilds the trips behind the golf days from the presidential calendar, so
// travel costs can be counted per round trip (the unit GAO reports) instead
// of per golf day.
//
// Method: for every night of the term, find where the president slept from
// the last logged arrival that day (arrivals before 5 AM ET close the previous
// day, so a return that lands at 1:38 AM does not add a day to the trip). A
// night without any logged arrival is spent where the previous one was. A
// trip's stay is the run of nights spent in the golf destination's region,
// from the day he left Washington (or arrived, when he came from elsewhere)
// to the day he left again; the round trip adds any stops on the way there or
// back.

import { GolfLocation } from '../types';
import {
  addDays,
  ARRIVAL_PLACE,
  daysBetween,
  effectiveMinutes,
  isLoggedRow,
  NIGHT_BOUNDARY_MINUTES,
  refileDrives,
  type CalendarRow,
  type EtMoment,
} from './calendar';

export type Region = 'DC' | 'FL' | 'NJ' | 'SCOTLAND' | 'IRELAND' | 'WEST' | 'OTHER';

/** Region of each golf-day label. DC days are local motorcade outings, not trips. */
export const LABEL_REGION: Record<GolfLocation, Region> = {
  [GolfLocation.MAR_A_LAGO]: 'FL',
  [GolfLocation.WEST_PALM]: 'FL',
  [GolfLocation.JUPITER_FL]: 'FL',
  [GolfLocation.DORAL_FL]: 'FL',
  [GolfLocation.FLORIDA]: 'FL',
  [GolfLocation.BEDMINSTER]: 'NJ',
  [GolfLocation.NEW_JERSEY]: 'NJ',
  [GolfLocation.PHILADELPHIA]: 'NJ',
  [GolfLocation.WASHINGTON_DC]: 'DC',
  [GolfLocation.STERLING_VA]: 'DC',
  [GolfLocation.SCOTLAND]: 'SCOTLAND',
  [GolfLocation.IRELAND]: 'IRELAND',
  [GolfLocation.LAS_VEGAS]: 'WEST',
  [GolfLocation.LOS_ANGELES]: 'WEST',
};

export const regionForLabel = (label: string): Region =>
  LABEL_REGION[label as GolfLocation] ?? 'OTHER';

// Washington and its suburbs. The calendar often gives a White House room as
// the place, and spells some names more than one way ("The White Hose").
const WASHINGTON = new RegExp(
  [
    'white h', 'whie house', 'oval office', 'joint base andre', 'courses at andrews', 'south lawn',
    'north lawn', 'portico', 'the sticks', 'briefing room', 'east room', 'ellipse', 'cabinet room',
    'rose garden', 'state dining', 'roosevelt room', 'private dining', 'grand foyer', 'blue room',
    'red room', 'palm room', 'situation room', 'cross hall', 'diplomatic reception', 'state floor',
    'indian treaty', 'executive residence', 'tennis court', 'family theater', 'stakeout',
    'south court auditorium', 'blair house', 'washington', '\\bd\\.?c\\b', 'kennedy center',
    'u\\.s\\. capitol', 'supreme court', 'national archives', 'national mall', 'national cathedral',
    'national building museum', 'lincoln memorial', 'mellon auditorium', 'institute of peace',
    'naval observatory', 'federal reserve', 'lafayette', 'museum of the bible', "st\\. john's episcopal",
    'fort lesley', 'park police', 'walter reed', 'pentagon', 'arlington (national|memorial)',
    'department of', 'state department', 'environmental protection agency', 'capit[oa]l one arena',
    "people's house", 'dulles', 'mount vernon', 'quantico', 'leesburg', 'national harbor',
    'gaylord national', 'landover',
  ].join('|'),
  'i'
);

// Calendar place names -> region. First match wins; anything unmatched is
// 'OTHER' (official travel elsewhere).
const PLACE_REGIONS: Array<[Region, RegExp]> = [
  ['FL', /mar-a-lago|palm beach|jupiter|doral|miami|north perry|, fl\b|florida/i],
  ['NJ', /bedminster|morristown|newark|, nj\b|new jersey/i],
  ['SCOTLAND', /scotland|turnberry|aberdeen|prestwick|lossiemouth/i],
  ['IRELAND', /ireland|doonbeg|shannon/i],
  ['WEST', /los angeles|las vegas|, ca\b|, nv\b|california|nevada/i],
  ['DC', WASHINGTON],
];

export const regionForPlace = (location: string | null): Region => {
  if (!location) return 'OTHER';
  return PLACE_REGIONS.find(([, pattern]) => pattern.test(location))?.[0] ?? 'OTHER';
};

const ARRIVAL = /\bPresident\b.*\barriv(e|es|ed)\b/i;

/**
 * Region an arrival puts him in: the place the row names ("arrives at Joint
 * Base Andrews"), or its location when that place is not one we know. The
 * location is sometimes wrong (a Joint Base Andrews arrival filed at Palm
 * Beach International Airport).
 */
const arrivalRegion = (row: CalendarRow): Region => {
  const named = ARRIVAL_PLACE.exec(row.details ?? '')?.[1];
  const region = named ? regionForPlace(named) : 'OTHER';
  return region === 'OTHER' ? regionForPlace(row.location) : region;
};

/**
 * Region in which the president spent each night from `from` to `to`
 * (inclusive), keyed by the date the night starts.
 */
export const nightRegions = (
  rows: CalendarRow[],
  from: string,
  to: string,
  now: EtMoment
): Map<string, Region> => {
  // Last logged arrival per night, by (calendar date, minutes).
  const lastArrival = new Map<string, { order: string; region: Region }>();
  for (const row of rows) {
    if (!row || !isLoggedRow(row, now) || !ARRIVAL.test(row.details ?? '')) continue;
    const minutes = effectiveMinutes(row);
    if (minutes === null) continue;
    const night = minutes < NIGHT_BOUNDARY_MINUTES ? addDays(row.date, -1) : row.date;
    const order = `${row.date} ${String(minutes + 1440).padStart(5, '0')}`;
    const current = lastArrival.get(night);
    if (!current || order >= current.order) {
      lastArrival.set(night, { order, region: arrivalRegion(row) });
    }
  }

  const result = new Map<string, Region>();
  let region: Region = 'DC';
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const arrival = lastArrival.get(date);
    if (arrival) region = arrival.region;
    result.set(date, region);
  }
  return result;
};

export interface Trip {
  region: Region;
  /** First day of the stay: the day he left Washington or, when he came from
   * elsewhere, the day he arrived. */
  start: string;
  /** Last day of the stay, the day he left; equals `start` for a same-day
   * trip, and is today while the trip is under way. */
  end: string;
  /** Day he left Washington: before `start` when he stopped elsewhere first. */
  departed: string;
  /** Day he got back to Washington: after `end` when he went on elsewhere. */
  returned: string;
  /** Calendar days of the stay, start to end inclusive. */
  days: number;
  /** Nights of the stay: days - 1. */
  nights: number;
  /** True while he is still there (the trip's last night is tonight). */
  ongoing: boolean;
  golfDays: string[];
  /** Notable official or political events logged on the round trip outside
   * Washington, stops on the way included. */
  officialEvents: string[];
}

// Events that show a trip had business besides golf: meetings with foreign
// leaders and officials, speeches and addresses, rallies, fundraisers and
// party events, ceremonies, disaster visits and official announcements.
// Routine items ("Executive Time", "Policy Meeting", press lids, interviews,
// calls) and leisure (games, fights, parties, shopping) are not listed.
const OFFICIAL_EVENT = new RegExp(
  [
    'bilateral',
    'prime minister',
    'taoiseach',
    'president of (the )?[a-z]',
    'chancellor',
    '\\bking\\b',
    '\\bqueen\\b',
    'secretary.general',
    '\\bambassador\\b',
    'courtesy call',
    'state visit',
    'summit',
    'trade (deal|agreement)',
    '\\bsigns?\\b.*\\b(deal|agreement)\\b',
    '\\bceremony\\b',
    'commencement',
    'funeral',
    'dignified transfer',
    'cabinet meeting',
    '(delivers|streams) (remarks|an address|a speech)',
    '\\baddresses\\b',
    '\\b(press|news) conference',
    '\\bannounce(s|ment)\\b',
    '\\bFII\\b|investment initiative',
    'forum club',
    'event with',
    '\\brally\\b',
    'fundrais(er|ing)',
    'maga inc',
    '\\brnc\\b',
    '\\bgop\\b',
    '\\bcpac\\b',
    '\\bgala\\b',
    'roundtable',
    'reception',
    'disaster|hurricane|affected by',
  ].join('|'),
  'i'
);
const NOT_OFFICIAL =
  /tele-?rally|executive time|policy meeting|lid called|pool call time|executive orders?|text message/i;

const MAX_OFFICIAL_EVENTS = 6;

const describeEvent = (details: string): string =>
  details
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/^The President (and the First Lady )?/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());

/**
 * Trips containing the given golf days. Days in the DC region are local
 * outings and get no trip; neither do days whose region is unknown. A move
 * filed under Bedminster that the press pool logged too soon after he left the
 * White House, or too soon before he got back, to have been there is counted
 * at the Virginia club, as the sync counts it (utils/calendar.ts
 * refileDrives).
 */
export const buildTrips = (
  calendar: CalendarRow[],
  golfDays: Array<{ date: string; region: Region }>,
  now: EtMoment,
  termStart: string
): Trip[] => {
  const away = golfDays.filter((g) => g.region !== 'DC' && g.region !== 'OTHER');
  if (away.length === 0) return [];
  const rows = refileDrives(calendar, now);

  const firstDate = addDays(
    [termStart, ...away.map((g) => g.date)].sort()[0],
    -1
  );
  const nights = nightRegions(rows, firstDate, now.date, now);

  const trips = new Map<string, Trip>();
  for (const { date, region } of away.sort((a, b) => a.date.localeCompare(b.date))) {
    let start = date;
    while (nights.get(addDays(start, -1)) === region) start = addDays(start, -1);
    let end = date;
    while (end < now.date && nights.get(end) === region) end = addDays(end, 1);
    const ongoing = end === now.date && nights.get(end) === region && date <= now.date;

    const key = `${region}|${start}`;
    const existing = trips.get(key);
    if (existing) {
      if (end > existing.end) existing.end = end;
      existing.ongoing = existing.ongoing || ongoing;
      existing.golfDays.push(date);
      continue;
    }
    trips.set(key, {
      region,
      start,
      end,
      departed: start,
      returned: end,
      days: 0,
      nights: 0,
      ongoing,
      golfDays: [date],
      officialEvents: [],
    });
  }

  const result = Array.from(trips.values()).sort((a, b) => a.start.localeCompare(b.start));
  // Nights of every stay, so a round trip never runs into another trip.
  const stayNights = new Set<string>();
  for (const trip of result) {
    for (let date = trip.start; date < trip.end || (trip.ongoing && date === trip.end); date = addDays(date, 1)) {
      stayNights.add(date);
    }
  }
  const elsewhere = (date: string): boolean => {
    const region = nights.get(date);
    return region !== undefined && region !== 'DC' && !stayNights.has(date);
  };
  for (const trip of result) {
    trip.days = daysBetween(trip.start, trip.end) + 1;
    trip.nights = trip.days - 1;
    // Stops on the way: nights away from Washington just before the stay, and
    // just after it until he was back.
    trip.departed = trip.start;
    trip.returned = trip.end;
    while (elsewhere(addDays(trip.departed, -1))) trip.departed = addDays(trip.departed, -1);
    while (trip.returned < now.date && elsewhere(trip.returned)) trip.returned = addDays(trip.returned, 1);

    const seen = new Set<string>();
    const tripRows = rows
      .filter((row) => row && row.date >= trip.departed && row.date <= trip.returned && isLoggedRow(row, now))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    for (const row of tripRows) {
      const details = row.details ?? '';
      if (!OFFICIAL_EVENT.test(details) || NOT_OFFICIAL.test(details)) continue;
      // Business in Washington before he left or after he got back is not
      // business of the trip; business at stops on the way is.
      if (regionForPlace(row.location) === 'DC') continue;
      const text = describeEvent(details);
      if (seen.has(text)) continue;
      seen.add(text);
    }
    trip.officialEvents = Array.from(seen).slice(0, MAX_OFFICIAL_EVENTS);
  }
  return result;
};
