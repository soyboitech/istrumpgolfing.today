import { useMemo } from 'react';
import { TermStart } from '../types';
import { daysInOfficeThrough, getEasternTimeISO } from '../utils/dateHelpers';
import useHasMounted from './useHasMounted';

interface UseTermDatesResult {
    daysSinceStart: number | null;
    /** Today's Eastern Time date ("YYYY-MM-DD"), once mounted. Pages answer
     * "is he golfing today?" from events[todayIso] (utils/evidence.ts). */
    todayIso: string | null;
}

const pad = (n: number): string => String(n).padStart(2, '0');

export default function useTermDates(termStart: TermStart): UseTermDatesResult {
    const hasMounted = useHasMounted();

    // Read the browser's clock once mounted, and again only if termStart
    // changes.
    return useMemo(() => {
        if (!hasMounted) return { daysSinceStart: null, todayIso: null };

        // The ET calendar date, to match the dataset's date keys.
        const todayIso = getEasternTimeISO();

        // Days in office through today's Eastern Time date, counted the same
        // way as getStaticProps (first day and today both count).
        const termStartISO = `${termStart.year}-${pad(termStart.month)}-${pad(termStart.day)}`;
        return { daysSinceStart: daysInOfficeThrough(termStartISO, todayIso), todayIso };
    }, [termStart, hasMounted]);
}
