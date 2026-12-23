// data/status.ts
import {
    EventType,
    Events,
    GolfLocation,
    isEventType,
    isVisitKind,
    type VisitEvidence,
} from '../types';
import type { Trip } from '../utils/trips';
import { getEasternTimeISO } from '../utils/dateHelpers';
import { runInstant } from '../utils/runClock';
import golfEventsJson from './golf-events.json';
import tripsJson from './trips.json';

interface StatusData {
    events: Events;
    /** Trips away behind the golf days, rebuilt by the sync (data/trips.json). */
    trips: Trip[];
    termStart: Date;
}

interface RawEvent {
    location: string;
    url: string;
    type: string;
    evidence?: unknown;
}

const LOCATIONS = new Set<string>(Object.values(GolfLocation));
const isGolfLocation = (value: string): value is GolfLocation => LOCATIONS.has(value);

const parseEvidence = (raw: unknown): VisitEvidence | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const e = raw as Record<string, unknown>;
    if (!isVisitKind(e.kind)) return undefined;
    const text = (v: unknown): string | null => (typeof v === 'string' ? v : null);
    return {
        venue: text(e.venue),
        arrival: text(e.arrival),
        departure: text(e.departure),
        hours: typeof e.hours === 'number' ? e.hours : null,
        visits: typeof e.visits === 'number' ? e.visits : 0,
        kind: e.kind,
        golfLogged: e.golfLogged === true,
        pool: e.pool === true,
        scheduleTimes: e.scheduleTimes === true,
    };
};

// Convert JSON events to typed Events. A label that is not a GolfLocation is
// an error, not a warning: dropping the day would silently change every total.
// Days after today (Eastern Time) are left out; they have not happened yet.
function parseEvents(today: string): Events {
    const events: Events = {};
    for (const [date, data] of Object.entries(golfEventsJson as Record<string, RawEvent>)) {
        if (date > today) continue;
        if (!isGolfLocation(data.location)) {
            throw new Error(
                `golf-events.json: unknown location "${data.location}" on ${date}. ` +
                    'Add it to the GolfLocation enum in types.ts or fix the label.'
            );
        }
        if (!isEventType(data.type)) {
            throw new Error(`golf-events.json: unknown event type "${data.type}" on ${date}.`);
        }
        const evidence = parseEvidence(data.evidence);
        events[date] = {
            location: data.location,
            url: data.url,
            type: data.type as EventType,
            ...(evidence ? { evidence } : {}),
        };
    }
    return events;
}

/**
 * Presidential golf tracking data.
 * Events are loaded from golf-events.json and trips from trips.json; both are
 * written by scripts/sync-golf-dates.ts.
 */
export const statusData: StatusData = {
    events: parseEvents(getEasternTimeISO(runInstant())),
    trips: tripsJson as Trip[],
    termStart: new Date(2025, 0, 20),
};

export const getStatusData = (): StatusData => statusData;
