// data/costModel.ts
//
// Rates for the taxpayer-cost estimate. Costs are counted per trip, the unit
// in which GAO reports them: a trip costs a fixed amount for the round-trip
// flights plus an amount for each day of the stay (Coast Guard patrols,
// protection, and travel, lodging and meals).
//
// Each destination has a central formula and alternative formulas: other
// defensible readings of the evidence. A trip's low and high estimates are
// the lowest and highest of its destination's formulas for a trip of that
// length, so low <= central <= high for every trip. Every rate says where it
// comes from. Amounts are in 2017 dollars, GAO's dollar year, and leave out
// salaries and classified costs, as GAO's do.
//
// Golf outings near Washington are not costed: they usually go by motorcade,
// which adds none of the costs GAO counted (aircraft, boats, travel).
//
// utils/costs.ts applies these rates to data/trips.json.

import type { Region } from '../utils/trips';

export const DOLLAR_YEAR = 2017;

export interface Source {
  label: string;
  url: string;
}

/** Cost of a trip = perTrip + perDay x calendar days of the stay. */
export interface CostFormula {
  /** Per round trip. */
  perTrip: number;
  /** Per calendar day of the stay, arrival and departure days included. */
  perDay: number;
}

export interface RegionRates {
  /** Display name of the destination. */
  label: string;
  central: CostFormula;
  /** Other readings of the evidence; they set each trip's low and high. */
  alternatives: CostFormula[];
  /** How the rates were set. */
  basis: string;
  sources: Source[];
}

export const GAO_19_178: Source = {
  label: 'GAO-19-178, Presidential Travel (January 2019)',
  url: 'https://www.gao.gov/products/gao-19-178',
};

const FACTBASE_CALENDAR: Source = {
  label: 'Factbase calendar (logged flight times)',
  url: 'https://rollcall.com/factbase/trump/topic/calendar/',
};

const AIR_FORCE_FLIGHT_COSTS: Source = {
  label: 'Air Force flight costs released to Judicial Watch (2018)',
  url: 'https://www.judicialwatch.org/judicial-watch-recent-president-trump-flights-cost-3199188-30/',
};

const SECRET_SERVICE_RECORDS: Source = {
  label: 'Secret Service travel costs released to Judicial Watch',
  url: 'https://www.judicialwatch.org/judicial-watch-sues-secret-service-trump-travel-expense-records/',
};

const HUFFPOST_BEDMINSTER: Source = {
  label: 'HuffPost, August 2020',
  url: 'https://www.huffpost.com/entry/trump-bedminster-again_n_5f36f189c5b69fa9e2fb73a5',
};

const HUFFPOST_SCOTLAND: Source = {
  label: 'HuffPost, July 2025',
  url: 'https://www.huffpost.com/entry/trump-scotland-golf-vacation_n_688278b0e4b01be72b3e620b',
};

export const LOUDOUN_SHERIFF: Source = {
  label: 'WTOP, May 2025',
  url: 'https://wtop.com/loudoun-county/2025/05/loudoun-co-sheriffs-office-provides-help-to-secret-service-during-trumps-golf-visits-who-should-pay-for-that',
};

/**
 * GAO-19-178: four trips to Mar-a-Lago, February 3 to March 5, 2017, 14
 * calendar days and 10 nights. Components as GAO reports them, in dollars.
 */
export const GAO_FLORIDA = {
  totalCost: 13_568_000,
  trips: 4,
  days: 14,
  nights: 10,
  /** Defense: operating costs of Air Force One and the cargo and support aircraft. */
  defenseAircraft: 7_499_000,
  /** Defense: temporary duty (travel, lodging, meals and incidentals). */
  defenseTravel: 969_000,
  coastGuard: 3_422_000,
  secretService: 1_643_000,
  /** Other Homeland Security components ($6,000) and other agencies ($29,000). */
  other: 35_000,
} as const;

/**
 * Round-trip flying time of Air Force One, from the departure and arrival
 * times the press pool logged in the Factbase calendar.
 */
export const FLIGHT_HOURS = {
  /** Joint Base Andrews to Palm Beach and back: medians of this term's logged legs, 1.9 and 1.8 hours. */
  FL: 3.7,
  /** Joint Base Andrews to Morristown and back: medians of this term's logged legs, 0.6 hours each way. */
  NJ: 1.25,
  /** July 2025: Andrews to Prestwick 5.6 hours, Prestwick to Lossiemouth 0.5, Lossiemouth to Andrews 6.4. */
  SCOTLAND: 12.5,
  /** September 2026: Andrews to Dublin 6.05 hours, Dublin to Shannon 0.8, Shannon to Andrews 6.5. */
  IRELAND: 13.3,
  /** August 2026: Andrews to Los Angeles 4.3 hours, Los Angeles to Las Vegas 0.75, Las Vegas to Andrews 3.85. */
  WEST: 8.9,
} as const;

/**
 * Air Force cost per flying hour of the VC-25A (Air Force One) in fiscal
 * 2017, as charged in the flight records released to Judicial Watch
 * (6.8 hours = $968,184 for a September 2017 trip).
 */
export const VC25A_PER_HOUR_FY2017 = 142_380;

// Florida. Per trip: Defense aircraft costs, which are incurred once per
// round trip. Per day: everything else (Coast Guard patrols, Secret Service,
// travel, lodging and meals), which accrues while he is there. The four GAO trips
// sum to GAO's total under every formula.
const FL_CENTRAL: CostFormula = {
  perTrip: GAO_FLORIDA.defenseAircraft / GAO_FLORIDA.trips,
  perDay: (GAO_FLORIDA.totalCost - GAO_FLORIDA.defenseAircraft) / GAO_FLORIDA.days,
};
/** GAO's average per trip, whatever the trip's length. */
const FL_PER_TRIP_AVERAGE: CostFormula = { perTrip: GAO_FLORIDA.totalCost / GAO_FLORIDA.trips, perDay: 0 };
/** GAO's average per calendar day. */
const FL_PER_DAY_AVERAGE: CostFormula = { perTrip: 0, perDay: GAO_FLORIDA.totalCost / GAO_FLORIDA.days };

/** Defense aircraft cost per hour of presidential flying: GAO's Florida cost per round trip over its flying time. */
export const AIRLIFT_PER_HOUR = FL_CENTRAL.perTrip / FLIGHT_HOURS.FL;
/** GAO's per-day costs without the Coast Guard patrol: Secret Service, military travel, other agencies. */
export const PROTECTION_PER_DAY =
  (GAO_FLORIDA.totalCost - GAO_FLORIDA.defenseAircraft - GAO_FLORIDA.coastGuard) / GAO_FLORIDA.days;
const SECRET_SERVICE_PER_DAY = GAO_FLORIDA.secretService / GAO_FLORIDA.days;

/** $1.87M, $189K: rates as quoted in the basis texts. */
const usd = (amount: number): string =>
  amount >= 1_000_000 ? `$${(amount / 1_000_000).toFixed(2)}M` : `$${Math.round(amount / 1000)}K`;

/** Flights scaled from GAO by flying time, plus protection and travel for each day there. */
const scaledFromGao = (hours: number): CostFormula => ({
  perTrip: hours * AIRLIFT_PER_HOUR,
  perDay: PROTECTION_PER_DAY,
});

/** Trips across the Atlantic or the country: no published accounting, so GAO's Florida costs scaled by flying time. */
const longHaul = (hours: number): Pick<RegionRates, 'central' | 'alternatives'> => ({
  central: scaledFromGao(hours),
  alternatives: [
    // Air Force One alone and the Secret Service: the costs with a public rate.
    { perTrip: hours * VC25A_PER_HOUR_FY2017, perDay: SECRET_SERVICE_PER_DAY },
    // Everything GAO counted per Florida trip, scaled by flying time.
    { perTrip: (GAO_FLORIDA.totalCost / GAO_FLORIDA.trips) * (hours / FLIGHT_HOURS.FL), perDay: 0 },
  ],
});

const longHaulBasis = (hours: number, flights: string): string =>
  `No published accounting, so GAO’s Florida costs are scaled. Central: Defense aircraft costs of ${usd(FL_CENTRAL.perTrip)} per Florida round trip (about ${FLIGHT_HOURS.FL} hours of flying) scaled to the ${hours} hours logged ${flights}, plus GAO’s protection and travel costs per day without the Coast Guard (${usd(PROTECTION_PER_DAY)}). Low: Air Force One alone at the Air Force’s fiscal 2017 rate of $${VC25A_PER_HOUR_FY2017.toLocaleString('en-US')} an hour, plus the Secret Service (${usd(SECRET_SERVICE_PER_DAY)} a day). High: GAO’s whole cost per Florida trip (${usd(FL_PER_TRIP_AVERAGE.perTrip)}), scaled by flying time.`;

/**
 * Bedminster: two 2017 trips in Air Force and Secret Service records
 * released to Judicial Watch.
 */
const BEDMINSTER_RECORDS = {
  /** C-32 round trips billed at $15,994 an hour: 2.8 hours ($44,783.30) and 2.6 hours ($41,584.40). */
  flightPerTrip: (44_783.3 + 41_584.4) / 2,
  /** Secret Service travel: $398,727.24 for June 30 to July 3 and $198,892.65 for September 29 to October 1, 2017. */
  secretServicePerDay: (398_727.24 + 198_892.65) / 7,
};

/** HuffPost's estimate per Bedminster trip, whatever its length. */
const NJ_CENTRAL: CostFormula = { perTrip: 1_100_000, perDay: 0 };
const NJ_SCALED = scaledFromGao(FLIGHT_HOURS.NJ);
/** The longest trip for which the scaled formula is below HuffPost's figure (2 days). */
const NJ_SCALED_BELOW_CENTRAL_DAYS = Math.floor((NJ_CENTRAL.perTrip - NJ_SCALED.perTrip) / NJ_SCALED.perDay);

export const REGION_RATES: Record<Exclude<Region, 'OTHER'>, RegionRates> = {
  FL: {
    label: 'Florida (Mar-a-Lago)',
    central: FL_CENTRAL,
    alternatives: [FL_PER_TRIP_AVERAGE, FL_PER_DAY_AVERAGE],
    basis: `GAO counted $13.568M for four 2017 Mar-a-Lago trips (14 days). Central: Defense aircraft costs per round trip (${usd(FL_CENTRAL.perTrip)}); everything else (Coast Guard, Secret Service, travel, lodging and meals) per day of the stay (${usd(FL_CENTRAL.perDay)}). Range: GAO’s average per trip (${usd(FL_PER_TRIP_AVERAGE.perTrip)}, whatever the length) and its average per day (${usd(FL_PER_DAY_AVERAGE.perDay)}); the per-day average is the lower for trips shorter than GAO’s 3.5-day average, the per-trip average for longer ones. Two trips stayed at Doral, in Miami, which needs no Coast Guard patrol; they are costed the same way.`,
    sources: [GAO_19_178],
  },
  NJ: {
    label: 'Bedminster, NJ',
    central: NJ_CENTRAL,
    alternatives: [
      { perTrip: BEDMINSTER_RECORDS.flightPerTrip, perDay: BEDMINSTER_RECORDS.secretServicePerDay },
      NJ_SCALED,
    ],
    basis: `Central: HuffPost’s $1.1M per Bedminster trip (shorter flights on a smaller plane, no Coast Guard), whatever its length, the estimate it has used since 2020. Low: the costs in public records for two 2017 trips, a C-32 round trip (${usd(BEDMINSTER_RECORDS.flightPerTrip)}) and Secret Service travel (${usd(BEDMINSTER_RECORDS.secretServicePerDay)} a day). High: GAO’s Florida aircraft costs scaled to the ${FLIGHT_HOURS.NJ} hours logged to Morristown and back, plus GAO’s protection and travel costs per day without the Coast Guard (${usd(PROTECTION_PER_DAY)}); for a trip of ${NJ_SCALED_BELOW_CENTRAL_DAYS} days or less that comes to less than $1.1M, so the central figure is also the high.`,
    sources: [HUFFPOST_BEDMINSTER, AIR_FORCE_FLIGHT_COSTS, SECRET_SERVICE_RECORDS, GAO_19_178],
  },
  SCOTLAND: {
    label: 'Scotland',
    ...longHaul(FLIGHT_HOURS.SCOTLAND),
    basis: `${longHaulBasis(FLIGHT_HOURS.SCOTLAND, 'to Scotland, between its two courses and back')} HuffPost estimated $9.7M for this trip before it began.`,
    sources: [GAO_19_178, FACTBASE_CALENDAR, AIR_FORCE_FLIGHT_COSTS, HUFFPOST_SCOTLAND],
  },
  IRELAND: {
    label: 'Ireland',
    ...longHaul(FLIGHT_HOURS.IRELAND),
    basis: longHaulBasis(FLIGHT_HOURS.IRELAND, 'to Dublin, on to Shannon and back'),
    sources: [GAO_19_178, FACTBASE_CALENDAR, AIR_FORCE_FLIGHT_COSTS],
  },
  WEST: {
    label: 'West Coast',
    ...longHaul(FLIGHT_HOURS.WEST),
    basis: longHaulBasis(FLIGHT_HOURS.WEST, 'to Los Angeles, on to Las Vegas and back'),
    sources: [GAO_19_178, FACTBASE_CALENDAR, AIR_FORCE_FLIGHT_COSTS],
  },
  DC: {
    label: 'Washington area',
    central: { perTrip: 0, perDay: 0 },
    alternatives: [],
    basis:
      'Not costed. Golf outings near Washington usually go by motorcade from the White House, which adds none of the costs GAO counted (aircraft, boats, and travel, lodging and meals); the agents and drivers are paid either way. The few helicopter flights the calendar logs are not costed either. We found no published cost for an outing. The Loudoun County sheriff’s office, which helps the Secret Service at the Sterling club, says it is not reimbursed.',
    sources: [GAO_19_178, LOUDOUN_SHERIFF],
  },
};

/** Consumer prices (CPI-U, U.S. city average) from DOLLAR_YEAR to the latest month, for the inflation note. */
export const CPI_ADJUSTMENT = {
  /** Latest month published, e.g. "October 2026". */
  asOf: 'October 2026',
  /** CPI-U October 2026 (337.511) over the 2017 annual average (245.120). */
  factor: 337.511 / 245.12,
  source: {
    label: 'BLS consumer price index (CPI-U)',
    url: 'https://data.bls.gov/timeseries/CUUR0000SA0',
  } as Source,
};
