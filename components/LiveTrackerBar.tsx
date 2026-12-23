// components/LiveTrackerBar.tsx
import styles from '../styles/liveTrackerBar.module.css';
import statsJson from '../public/stats.json';
import { formatShortDate } from '../utils/dateHelpers';

// Build date comes from stats.json, which scripts/generate-stats.ts rewrites
// at the start of every build (and every daily cron rebuild). So "Updated"
// reflects the freshness of the deployed artifact, not the user's local
// clock — important so the date matches the data we're showing.
const BUILD_DATE_ISO = statsJson.currentDate;
const BUILD_DATE_LABEL = formatShortDate(BUILD_DATE_ISO);

interface LiveTrackerBarProps {
  /** Home page passes the live golf state; other pages render a static brand strip. */
  isGolfingToday?: boolean;
  /** Gates the live pulse animation until after hydration. */
  hasMounted?: boolean;
}

const LiveTrackerBar = ({ isGolfingToday = false, hasMounted = true }: LiveTrackerBarProps) => {
  const isYes = hasMounted && isGolfingToday;

  return (
    <div className={styles.bar} role="status" aria-live="polite">
      <div className={styles.inner}>
        <div className={styles.left}>
          <span
            className={`${styles.dot} ${isYes ? styles.dotYes : styles.dotLive}`}
            aria-hidden="true"
          />
          <span className={`${styles.label} ${isYes ? styles.labelYes : ''}`}>
            {isYes ? 'AT A GOLF CLUB TODAY' : 'LIVE TRACKER'}
          </span>
          <span className={styles.sep} aria-hidden="true">
            ·
          </span>
          <span className={styles.muted}>
            Updated <time dateTime={BUILD_DATE_ISO}>{BUILD_DATE_LABEL}</time>
          </span>
        </div>
      </div>
    </div>
  );
};

export default LiveTrackerBar;
