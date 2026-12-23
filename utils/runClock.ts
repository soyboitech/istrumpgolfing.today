// utils/runClock.ts
//
// The moment a data run is evaluated at. The auto-update workflow sets
// RUN_AT once (an ISO timestamp) so the sync, the stats build and the social
// poster all agree on "today" even if a run straddles midnight Eastern Time.
// Unset (local builds, the website) it is simply now.

export const runInstant = (): Date => {
  const value = typeof process !== 'undefined' ? process.env?.RUN_AT : undefined;
  if (!value) return new Date();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};
