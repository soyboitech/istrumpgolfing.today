// types.ts

/**
 * Event types for presidential location tracking.
 * - 'golf': A day at a golf club (utils/evidence.ts decides which count)
 * - 'arrival'/'departure': Travel to/from locations (not counted as golf)
 * - 'golf_arrival'/'golf_departure': Combined travel and golf events
 *
 * Note: Currently all events in status.ts use 'golf' type. Other types
 * are supported for future detailed tracking or historical data import.
 */
export type EventType =
    | 'golf'
    | 'arrival'
    | 'departure'
    | 'golf_arrival'
    | 'golf_departure';

/** Event types that count as golf days */
export const GOLF_EVENT_TYPES = ['golf', 'golf_arrival', 'golf_departure'] as const;

/** All valid event types */
export const ALL_EVENT_TYPES = ['golf', 'arrival', 'departure', 'golf_arrival', 'golf_departure'] as const;

export const isEventType = (type: string): type is EventType =>
    ALL_EVENT_TYPES.includes(type as EventType);

/** Check if an event type counts as a golf day */
export const isGolfEventType = (type: EventType): boolean =>
    GOLF_EVENT_TYPES.includes(type as typeof GOLF_EVENT_TYPES[number]);

const EVENT_LABELS: Record<EventType, string> = {
    golf: 'Visited golf club',
    arrival: 'Arrived at location',
    departure: 'Departed location',
    golf_arrival: 'Arrived at golf club',
    golf_departure: 'Departed golf club',
};

export const getEventLabel = (type: EventType): string => EVENT_LABELS[type];

export enum GolfLocation {
    MAR_A_LAGO = "Mar-a-Lago",
    WEST_PALM = "West Palm Beach, FL",
    JUPITER_FL = "Jupiter, FL",
    DORAL_FL = "Doral, FL",
    BEDMINSTER = "Bedminster, NJ",
    STERLING_VA = "Sterling, VA",
    WASHINGTON_DC = "Washington, DC",
    SCOTLAND = "Scotland",
    IRELAND = "Ireland",
    LAS_VEGAS = "Las Vegas, NV",
    LOS_ANGELES = "Los Angeles, CA",
    FLORIDA = "Florida", // Generic fallback
    NEW_JERSEY = "New Jersey", // Generic fallback
    PHILADELPHIA = "Philadelphia, PA"
}

/**
 * What the presidential calendar shows about a day at a golf club. Derived by
 * utils/calendar.ts from the arrival and departure rows: the press pool's,
 * or, once the day is over, the White House's published schedule.
 * - 'daytime':  arrived before 3 PM local time and stayed 2.5 hours or more
 * - 'stay':     staying overnight at a club property (Bedminster, Turnberry,
 *               Doonbeg, Doral) without a logged visit to the course
 * - 'arrival':  arrived at a club property at or after 3 PM local time to
 *               spend the night
 * - 'evening':  first arrived at or after 3 PM local time and left the same
 *               evening (dinners, fundraisers, receptions)
 * - 'short':    a visit under 2.5 hours, or one whose arrival or departure
 *               was not logged
 * - 'unlogged': no calendar entry at a club that day; the day is counted on
 *               the strength of an independent source
 */
export type VisitKind = 'daytime' | 'stay' | 'arrival' | 'evening' | 'short' | 'unlogged';

export const VISIT_KINDS: readonly VisitKind[] = [
    'daytime',
    'stay',
    'arrival',
    'evening',
    'short',
    'unlogged',
] as const;

export const isVisitKind = (kind: unknown): kind is VisitKind =>
    typeof kind === 'string' && (VISIT_KINDS as readonly string[]).includes(kind);

/** Per-day evidence copied from the calendar into golf-events.json by the sync. */
export interface VisitEvidence {
    /** Venue name as the calendar logs it, e.g. "Trump National Golf Club Bedminster". */
    venue: string | null;
    /** First logged arrival at the venue, "HH:MM" Eastern Time. */
    arrival: string | null;
    /** Last logged departure from the venue, "HH:MM" Eastern Time. */
    departure: string | null;
    /** Hours at the venue, summed over the logged visits (arrival to departure). */
    hours: number | null;
    /** Logged visits that day: an arrival paired with a later departure. */
    visits: number;
    kind: VisitKind;
    /** The calendar explicitly logs golf play ("plays golf with ...", "golfs with ..."). */
    golfLogged: boolean;
    /**
     * The press pool logged him at the venue (a lid or a call time filed
     * there does not count). False when only the White House's published
     * schedule places him there, or when he was staying there and the pool
     * filed only lids or call times that day.
     */
    pool: boolean;
    /**
     * The arrival or departure shown is the time on the White House's
     * schedule, not one the press pool logged.
     */
    scheduleTimes: boolean;
}

export interface EventData {
    location: GolfLocation;
    url: string;
    type: EventType;
    /** Present when the calendar has rows for this day; see VisitEvidence. */
    evidence?: VisitEvidence;
}

export interface Events {
    [date: string]: EventData;
}

export interface TermStart {
    year: number;
    month: number;
    day: number;
}
