// components/Calendar.tsx
import { FC, useMemo, useState } from 'react';
import styles from '../styles/calendar.module.css';
import useTermDates from '../hooks/useTermDates';
import { Events, EventData, type VisitEvidence } from '../types';
import { formatLocalISO, formatShortDate } from '../utils/dateHelpers';
import {
  evidenceTier,
  isCalendarUrl,
  isCountedGolfDay,
  isUncountedClubDay,
  nonTrumpCourse,
  TIER_INFO,
  type EvidenceTier,
} from '../utils/evidence';

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const VIEWS = ['month', '90day', 'full'] as const;
type ViewKey = (typeof VIEWS)[number];

interface CalendarProps {
  events: Events;
  termStart: { year: number; month: number; day: number };
  daysSinceStart: number;
  daysGolfed: number;
}

interface DayCell {
  iso: string;
  date: Date;
  visit: boolean;
  /** At a golf club, but not a counted golf day (evening event or evening arrival). */
  evening: boolean;
  /** A counted day on which the calendar logs neither golf nor a daytime
   * visit: a day at a club resort, or a short or partly logged visit. Drawn
   * striped. */
  partial: boolean;
  inFuture: boolean;
}

const ymd = (d: Date) => formatLocalISO(d);

// Whole days since 1970-01-01 for a YYYY-MM-DD date, and back.
const dayNumber = (iso: string): number => Math.round(Date.parse(`${iso}T00:00:00Z`) / MS_PER_DAY);
const isoFromDayNumber = (n: number): string => new Date(n * MS_PER_DAY).toISOString().slice(0, 10);

// Counted days without golf reported or a logged daytime visit.
const PARTIAL_TIERS: EvidenceTier[] = ['stay', 'short'];

// "Trump National Golf Club Bedminster" -> "Bedminster"; falls back to the label.
const shortPlace = (event: EventData): string =>
  event.location.includes(',') ? event.location.split(',')[0] : event.location;

// "Trump Bedminster", or the course itself when it is not his (East Potomac).
const placeName = (event: EventData): string => nonTrumpCourse(event) ?? `Trump ${shortPlace(event)}`;

// "14:05" (ET) -> "2:05 PM"
const clock = (hhmm: string | null | undefined): string | null => {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

// Who logged the day's visit. Nothing when no one logged a time or golf that
// day: a day at a resort where he was staying, known from an arrival logged
// earlier, or a hand-added day the calendar does not log at a club.
const loggedBy = (evidence: VisitEvidence): string | null => {
  if (evidence.pool) {
    return evidence.scheduleTimes ? 'Press pool and White House schedule' : 'Press pool';
  }
  if (evidence.scheduleTimes || evidence.golfLogged) return 'White House schedule';
  return null;
};

const cellNote = (cell: DayCell, sep: string): string => {
  if (cell.visit) return `${sep}${cell.partial ? 'golf day, partial evidence' : 'golf day'}`;
  if (cell.evening) return `${sep}evening at a club, not counted`;
  return '';
};

const Calendar: FC<CalendarProps> = ({ events, termStart, daysSinceStart, daysGolfed }) => {
  const [view, setView] = useState<ViewKey>('month');
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  // The day the reader picked, if any.
  const [pickedIso, setPickedIso] = useState<string | null>(null);
  // Today's ET date, read on the client the way the page reads it
  // (useTermDates), so the calendar and the hero move to a new day together
  // when the page gets new props.
  const { todayIso } = useTermDates(termStart);

  // Lock "today" to ET on the client. Until that resolves we still render the
  // calendar (no CLS) — disabled-state just doesn't kick in until hydration.
  const today = useMemo(() => (todayIso ? new Date(todayIso + 'T00:00:00') : null), [todayIso]);

  // Once mounted, the latest counted golf day is selected until the reader
  // picks another.
  const lastGolfIso = useMemo(() => {
    const golfDates = Object.keys(events)
      .filter((d) => isCountedGolfDay(events[d]))
      .sort();
    return golfDates[golfDates.length - 1] ?? null;
  }, [events]);
  const selectedIso = pickedIso ?? (today ? lastGolfIso : null);

  const termStartDate = useMemo(
    () => new Date(termStart.year, termStart.month - 1, termStart.day),
    [termStart]
  );

  // Counted golf days drive every number; evening-only club days are shown
  // outlined but never counted (see utils/evidence.ts).
  const golfIsoSet = useMemo(() => {
    const set = new Set<string>();
    for (const [d, e] of Object.entries(events)) {
      if (isCountedGolfDay(e)) set.add(d);
    }
    return set;
  }, [events]);

  const eveningIsoSet = useMemo(() => {
    const set = new Set<string>();
    for (const [d, e] of Object.entries(events)) {
      if (isUncountedClubDay(e)) set.add(d);
    }
    return set;
  }, [events]);

  const partialIsoSet = useMemo(() => {
    const set = new Set<string>();
    for (const [d, e] of Object.entries(events)) {
      if (isCountedGolfDay(e) && PARTIAL_TIERS.includes(evidenceTier(e))) set.add(d);
    }
    return set;
  }, [events]);

  const totalGolfInRibbon = daysGolfed;

  // ---------- Year ribbon (one square per day from term start to today) ----------
  const ribbonDays = useMemo<DayCell[]>(() => {
    if (!today) return [];
    const days: DayCell[] = [];
    const cursor = new Date(termStartDate);
    while (cursor <= today) {
      const iso = ymd(cursor);
      const visit = golfIsoSet.has(iso);
      days.push({
        iso,
        date: new Date(cursor),
        visit,
        evening: eveningIsoSet.has(iso),
        partial: partialIsoSet.has(iso),
        inFuture: false,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return days;
  }, [termStartDate, today, golfIsoSet, eveningIsoSet, partialIsoSet]);

  // ---------- Month grid ----------
  const monthGrid = useMemo<(DayCell | null)[]>(() => {
    if (!today) return [];
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startDay = firstOfMonth.getDay();
    const cells: (DayCell | null)[] = [];
    for (let i = 0; i < startDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(year, month, d);
      const iso = ymd(date);
      const visit = golfIsoSet.has(iso);
      cells.push({
        iso,
        date,
        visit,
        evening: eveningIsoSet.has(iso),
        partial: partialIsoSet.has(iso),
        inFuture: date > today,
      });
    }
    return cells;
  }, [currentMonth, today, golfIsoSet, eveningIsoSet, partialIsoSet]);

  // ---------- 90-day heatmap (weeks as columns, days as rows) ----------
  const heatmap90 = useMemo(() => {
    if (!today) return { columns: [] as (DayCell | null)[][], visitsInWindow: 0 };
    const start = new Date(today);
    start.setDate(start.getDate() - 89);
    // Pad backward to Sunday so columns always start on Sunday.
    while (start.getDay() !== 0) start.setDate(start.getDate() - 1);

    const columns: (DayCell | null)[][] = [];
    const cursor = new Date(start);
    let visitsInWindow = 0;
    const windowStart = new Date(today.getTime() - 89 * MS_PER_DAY);

    while (cursor <= today) {
      const col: (DayCell | null)[] = [];
      for (let r = 0; r < 7; r++) {
        if (cursor > today) {
          col.push(null);
        } else {
          const iso = ymd(cursor);
          const visit = golfIsoSet.has(iso);
          if (visit && cursor >= windowStart) visitsInWindow++;
          col.push({
            iso,
            date: new Date(cursor),
            visit,
            evening: eveningIsoSet.has(iso),
            partial: partialIsoSet.has(iso),
            inFuture: false,
          });
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      columns.push(col);
    }
    return { columns, visitsInWindow };
  }, [today, golfIsoSet, eveningIsoSet, partialIsoSet]);

  // ---------- Stat cards under the 90-day heatmap ----------
  // Worked on whole day numbers from ISO dates, so a number and the date
  // range shown under it always agree, whatever the viewer's time zone.
  const heatmapStats = useMemo(() => {
    if (!today) return null;
    const startN = dayNumber(ymd(termStartDate));
    const todayN = dayNumber(ymd(today));
    const golfNs = [...golfIsoSet]
      .map(dayNumber)
      .filter((n) => n >= startN && n <= todayN)
      .sort((a, b) => a - b);

    // Last 30 days = today and the 29 days before it.
    const recentWindow = 30;
    const last30 = golfNs.filter((n) => n > todayN - recentWindow).length;
    const prev30 = golfNs.filter((n) => n <= todayN - recentWindow && n > todayN - 2 * recentWindow).length;

    let longestStreak = 0;
    let streak = 0;
    let lastN = -Infinity;
    for (const n of golfNs) {
      streak = n - lastN === 1 ? streak + 1 : 1;
      longestStreak = Math.max(longestStreak, streak);
      lastN = n;
    }

    // Longest run of days without a golf day: before the first, between two,
    // or from the last through today.
    let longestGap = 0;
    let gapFrom: number | null = null;
    let gapTo: number | null = null;
    let prev = startN - 1;
    for (const n of [...golfNs, todayN + 1]) {
      const length = n - prev - 1;
      if (length > longestGap) {
        longestGap = length;
        gapFrom = prev + 1;
        gapTo = n - 1;
      }
      prev = n;
    }

    return {
      last30,
      prev30Delta: last30 - prev30,
      longestStreak,
      longestGap,
      gapRange:
        gapFrom !== null && gapTo !== null
          ? `${formatShortDate(isoFromDayNumber(gapFrom))} – ${formatShortDate(isoFromDayNumber(gapTo))}`
          : null,
    };
  }, [today, golfIsoSet, termStartDate]);

  const goPrevMonth = () =>
    setCurrentMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1));
  const goNextMonth = () => {
    if (!today) return;
    const next = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
    // Don't navigate beyond the current month.
    if (next.getFullYear() > today.getFullYear() ||
      (next.getFullYear() === today.getFullYear() && next.getMonth() > today.getMonth())) {
      return;
    }
    setCurrentMonth(next);
  };

  const handleDayClick = (cell: DayCell | null) => {
    if (!cell || cell.inFuture) return;
    setPickedIso(cell.iso);
  };

  const monthLabel = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  // Selected-day data, derived (not stored separately so it stays in sync).
  const selectedData = selectedIso ? events[selectedIso] : null;
  const selectedCounted = !!selectedData && isCountedGolfDay(selectedData);
  const selectedTier = selectedData ? evidenceTier(selectedData) : null;
  const selectedEvidence = selectedData?.evidence;
  const selectedDateLabel = selectedIso
    ? new Date(selectedIso + 'T00:00:00').toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  const ribbonRangeLabel = `${formatShortDate(ymd(termStartDate))} – today · `;

  // Shared day-detail panel. Rendered by every view (month grid, full-term
  // ribbon, and the 90-day heatmap) so a click always surfaces the same
  // details — keeping the "Click any day for details" promise everywhere.
  const dayDetailPanel = (
    <aside className={styles.popover} aria-live="polite">
      <span className={styles.popoverArrow} aria-hidden="true" />
      {selectedIso ? (
        <>
          <div className={styles.popoverEyebrow}>{selectedDateLabel}</div>
          <div className={styles.popoverHeadline}>
            {selectedData
              ? selectedCounted
                ? `At ${placeName(selectedData)}`
                : `Evening at ${placeName(selectedData)} (not counted)`
              : 'No golf day'}
          </div>
          <dl className={styles.popoverList}>
            {selectedData && selectedTier && (
              <>
                <div className={styles.popoverRow}>
                  <dt>Evidence</dt>
                  <dd>{TIER_INFO[selectedTier].label}</dd>
                </div>
                <div className={styles.popoverRow}>
                  <dt>Location</dt>
                  <dd>{selectedEvidence?.venue ?? selectedData.location}</dd>
                </div>
                {(selectedEvidence?.arrival || selectedEvidence?.departure) && (
                  <div className={styles.popoverRow}>
                    <dt>Logged (ET)</dt>
                    <dd>
                      {clock(selectedEvidence.arrival) ?? '?'} &ndash;{' '}
                      {clock(selectedEvidence.departure) ?? '?'}
                      {selectedEvidence.hours !== null
                        ? ` (${selectedEvidence.hours} h at the club${
                            selectedEvidence.visits > 1 ? ` over ${selectedEvidence.visits} visits` : ''
                          })`
                        : ''}
                    </dd>
                  </div>
                )}
                {selectedEvidence && loggedBy(selectedEvidence) && (
                  <div className={styles.popoverRow}>
                    <dt>Logged by</dt>
                    <dd>{loggedBy(selectedEvidence)}</dd>
                  </div>
                )}
              </>
            )}
            {!selectedData && (
              <div className={styles.popoverEmpty}>
                No golf day logged for this day.
              </div>
            )}
          </dl>
          {selectedData && selectedTier && (
            <p className={styles.popoverNote}>{TIER_INFO[selectedTier].description}</p>
          )}
          {selectedData?.url && (
            <div className={styles.popoverFooter}>
              Source:{' '}
              <a
                href={selectedData.url}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.popoverLink}
              >
                {isCalendarUrl(selectedData.url) ? 'Factbase presidential calendar' : 'independent report'} &rarr;
              </a>
            </div>
          )}
        </>
      ) : (
        <div className={styles.popoverEmpty}>Select a day to see details.</div>
      )}
    </aside>
  );

  return (
    <section className={styles.calendarSection} aria-labelledby="calendar-section-title">
      <header className={styles.header}>
        <h2 id="calendar-section-title" className={styles.title}>
          Every day of the second term
        </h2>
        <div className={styles.segmented} role="tablist" aria-label="Calendar view">
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              className={`${styles.segBtn} ${view === v ? styles.segBtnActive : ''}`}
              onClick={() => setView(v)}
            >
              {v === 'month' ? 'This month' : v === '90day' ? 'Last 90 days' : 'Full term'}
            </button>
          ))}
        </div>
      </header>

      <p className={styles.subhead}>
        {ribbonRangeLabel}
        <strong className={styles.subheadAccent}>{totalGolfInRibbon} golf days</strong>
        {' across '}
        <strong>{daysSinceStart} days</strong>
      </p>

      {/* Year ribbon shows on Full term only — the GitHub-graph trick. */}
      {view === 'full' && ribbonDays.length > 0 && (
        <div className={styles.ribbon} aria-label="Visit pattern across the term">
          {ribbonDays.map((d) => (
            <button
              key={d.iso}
              type="button"
              className={`${styles.ribbonCell} ${d.visit ? styles.ribbonCellVisit : ''} ${
                d.partial ? styles.ribbonCellPartial : ''
              } ${d.evening ? styles.ribbonCellEvening : ''} ${
                selectedIso === d.iso ? styles.ribbonCellSelected : ''
              }`}
              onClick={() => handleDayClick(d)}
              title={`${d.iso}${cellNote(d, ': ')}`}
              aria-label={`${d.iso}${cellNote(d, ', ')}`}
            />
          ))}
        </div>
      )}

      {view === '90day' ? (
        <div className={styles.heatmapWrap}>
          <div className={styles.heatmapBox}>
            <div className={styles.heatmapInner}>
              <div className={styles.heatmapDayLabels} aria-hidden="true">
                {['', 'Mon', '', 'Wed', '', 'Fri', ''].map((l, i) => (
                  <div key={i} className={styles.heatmapDayLabel}>
                    {l}
                  </div>
                ))}
              </div>
              <div className={styles.heatmapGrid}>
                {heatmap90.columns.map((col, i) => (
                  <div key={i} className={styles.heatmapCol}>
                    {col.map((c, j) =>
                      c ? (
                        <button
                          key={c.iso}
                          type="button"
                          className={`${styles.heatmapCell} ${c.visit ? styles.heatmapCellVisit : ''} ${
                            c.partial ? styles.heatmapCellPartial : ''
                          } ${c.evening ? styles.heatmapCellEvening : ''} ${
                            selectedIso === c.iso ? styles.heatmapCellSelected : ''
                          }`}
                          onClick={() => handleDayClick(c)}
                          title={`${c.iso}${cellNote(c, ': ')}`}
                          aria-label={`${c.iso}${cellNote(c, ', ')}`}
                        />
                      ) : (
                        <div key={`gap-${i}-${j}`} className={styles.heatmapGap} aria-hidden="true" />
                      )
                    )}
                  </div>
                ))}
              </div>
            </div>
            <footer className={styles.heatmapFooter}>
              <span className={styles.heatmapHint}>Click any day for details</span>
              <span className={styles.heatmapLegend}>
                <span>No golf day</span>
                <span className={styles.legendSwatch} />
                <span className={`${styles.legendSwatch} ${styles.legendSwatchVisit}`} />
                <span>Golf day</span>
                <span
                  className={`${styles.legendSwatch} ${styles.legendSwatchPartial}`}
                  title="Counted, but the calendar logs no golf and no daytime visit: a day at a club resort, or a short or partly logged visit"
                />
                <span>Partial evidence</span>
                <span
                  className={`${styles.legendSwatch} ${styles.legendSwatchEvening}`}
                  title="Club visit without golf (an evening event or evening arrival): tracked, not counted as a golf day"
                />
                <span>Club visit, no golf</span>
              </span>
            </footer>
          </div>
          {dayDetailPanel}
          {heatmapStats && (
            <div className={styles.heatmapStatsRow}>
              <article className={styles.heatmapStatCard}>
                <div className={styles.heatmapStatLabel}>Golf days, last 30 days</div>
                <div className={styles.heatmapStatValue}>{heatmapStats.last30}</div>
                <div className={styles.heatmapStatSub}>
                  {heatmapStats.prev30Delta >= 0 ? '+' : ''}
                  {heatmapStats.prev30Delta} vs the 30 before
                </div>
              </article>
              <article className={styles.heatmapStatCard}>
                <div className={styles.heatmapStatLabel}>Longest streak</div>
                <div className={styles.heatmapStatValue}>
                  {heatmapStats.longestStreak} day{heatmapStats.longestStreak === 1 ? '' : 's'}
                </div>
                <div className={styles.heatmapStatSub}>Across the term</div>
              </article>
              <article className={styles.heatmapStatCard}>
                <div className={styles.heatmapStatLabel}>Longest gap</div>
                <div className={styles.heatmapStatValue}>
                  {heatmapStats.longestGap} day{heatmapStats.longestGap === 1 ? '' : 's'}
                </div>
                <div className={styles.heatmapStatSub}>{heatmapStats.gapRange ?? 'No data yet'}</div>
              </article>
            </div>
          )}
        </div>
      ) : (
        <div className={styles.monthRow}>
          <div className={styles.monthGrid}>
            <div className={styles.monthHeader}>
              <div className={styles.monthLabel}>{monthLabel}</div>
              <div className={styles.monthNav}>
                <button
                  type="button"
                  className={styles.monthNavBtn}
                  onClick={goPrevMonth}
                  aria-label="Previous month"
                >
                  ‹
                </button>
                <button
                  type="button"
                  className={styles.monthNavBtn}
                  onClick={goNextMonth}
                  aria-label="Next month"
                  disabled={
                    !!today &&
                    currentMonth.getFullYear() === today.getFullYear() &&
                    currentMonth.getMonth() === today.getMonth()
                  }
                >
                  ›
                </button>
              </div>
            </div>
            <div className={styles.weekdayRow} aria-hidden="true">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <div key={i} className={styles.weekday}>
                  {d}
                </div>
              ))}
            </div>
            <div className={styles.monthCells}>
              {monthGrid.map((cell, i) => {
                if (!cell) return <div key={`pad-${i}`} className={styles.dayPad} />;
                const isToday = today && cell.iso === ymd(today);
                const isSelected = selectedIso === cell.iso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleDayClick(cell)}
                    disabled={cell.inFuture}
                    className={`${styles.dayCell} ${cell.visit ? styles.dayCellVisit : ''} ${
                      cell.partial ? styles.dayCellPartial : ''
                    } ${cell.evening ? styles.dayCellEvening : ''} ${isToday ? styles.dayCellToday : ''} ${
                      isSelected ? styles.dayCellSelected : ''
                    } ${cell.inFuture ? styles.dayCellFuture : ''}`}
                    aria-label={`${cell.iso}${cellNote(cell, ', ')}${isToday ? ', today' : ''}`}
                    aria-pressed={isSelected}
                  >
                    {cell.date.getDate()}
                  </button>
                );
              })}
            </div>
            <footer className={styles.monthLegend}>
              <span>
                <span className={`${styles.swatch} ${styles.swatchVisit}`} /> Golf day
              </span>
              <span>
                <span
                  className={`${styles.swatch} ${styles.swatchPartial}`}
                  title="Counted, but the calendar logs no golf and no daytime visit: a day at a club resort, or a short or partly logged visit"
                />{' '}
                Partial evidence
              </span>
              <span>
                <span
                  className={`${styles.swatch} ${styles.swatchEvening}`}
                  title="Club visit without golf (an evening event or evening arrival): tracked, not counted as a golf day"
                />{' '}
                Club visit without golf (not counted)
              </span>
              <span>
                <span className={`${styles.swatch} ${styles.swatchEmpty}`} /> No golf day
              </span>
              <span>
                <span className={`${styles.swatch} ${styles.swatchToday}`} /> Today
              </span>
            </footer>
          </div>

          {dayDetailPanel}
        </div>
      )}
    </section>
  );
};

export default Calendar;
