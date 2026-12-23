// Shared fixtures for the calendar, sync, trip and cost tests.
import type { CalendarRow, EtMoment } from '../utils/calendar';
import type { VisitEvidence, VisitKind } from '../types';

export const POOL = 'Pool Report Schedule';
export const SCHEDULE = 'President Schedule';

export const DC_CLUB = 'Trump National Golf Club Washington DC';
export const BEDMINSTER = 'Trump National Golf Club Bedminster';
export const WPB = 'Trump International Golf Club West Palm Beach';
export const LA_CLUB = 'Trump National Golf Club Los Angeles';
export const TURNBERRY = 'Trump Turnberry, Girvan, Scotland';
export const DOONBEG = 'Trump International Golf Links and Hotel Ireland, Doonbeg';
export const DORAL = 'Trump National Doral Miami';
export const EAST_POTOMAC = 'East Potomac Golf Links';

/** Well after every fixture date. */
export const LATER: EtMoment = { date: '2030-01-01', time: '00:00:00' };

export const row = (
  date: string,
  time: string | null,
  details: string,
  location: string,
  type: string = POOL
): CalendarRow => ({ date, time, details, location, type });

/** A pool-logged arrival and departure at `venue`. */
export const visit = (
  date: string,
  venue: string,
  arrive = '09:30:00',
  depart = '14:30:00'
): CalendarRow[] => [
  row(date, arrive, `The President arrives at ${venue}`, venue),
  row(date, depart, `The President departs ${venue} for the White House`, venue),
];

export const evidence = (kind: VisitKind, overrides: Partial<VisitEvidence> = {}): VisitEvidence => ({
  venue: 'Test venue',
  arrival: '10:00',
  departure: '15:00',
  hours: 5,
  visits: 1,
  kind,
  golfLogged: false,
  pool: true,
  scheduleTimes: false,
  ...overrides,
});
