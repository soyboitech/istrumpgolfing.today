// components/home/Hero.tsx
import Image from 'next-image-export-optimizer';
import StatusPulse from '../StatusPulse';
import styles from '../../styles/hero.module.css';

interface HeroProps {
  /** Today is a counted golf day (utils/evidence.ts). */
  isGolfingToday: boolean;
  /** Today's course when it is not a Trump property (utils/evidence.ts nonTrumpCourse). */
  todayCourse?: string | null;
  /** Location of a club visit today that is not counted (an evening event or arrival). */
  eveningVisitLocation: string | null;
  hasMounted: boolean;
  daysGolfed: number;
  daysSinceStart: number;
  daysSinceLastGolf: number | null;
  lastGolfLocation: string | null;
}

// Render an English ordinal (1st, 2nd, 3rd, 4th, 21st, ...).
const ordinal = (n: number): string => {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
};

const Hero = ({
  isGolfingToday,
  todayCourse = null,
  eveningVisitLocation,
  hasMounted,
  daysGolfed,
  daysSinceStart,
  daysSinceLastGolf,
  lastGolfLocation,
}: HeroProps) => {
  const statusImage = isGolfingToday ? '/files/golf.webp' : '/files/sad.webp';
  const altText = isGolfingToday
    ? todayCourse
      ? 'Donald Trump at a golf course'
      : 'Donald Trump at one of his golf clubs'
    : 'Donald Trump, no golf day logged today';

  const subtitleNo =
    daysSinceLastGolf === null
      ? null
      : daysSinceLastGolf === 0
        ? 'today'
        : `${daysSinceLastGolf} day${daysSinceLastGolf === 1 ? '' : 's'} ago`;

  const golfDaysSoFar = (
    <>
      He&apos;s been at a Trump golf club during the day on{' '}
      <strong className={styles.strongWhite}>
        {daysGolfed} of {daysSinceStart} days
      </strong>{' '}
      of his second term.
    </>
  );

  return (
    <section className={styles.hero}>
      <div className={styles.left}>
        <div className={styles.eyebrow}>Is Trump golfing today?</div>
        <h1
          className={`${styles.answer} ${isGolfingToday ? styles.answerYes : styles.answerNo}`}
          aria-live="polite"
        >
          {isGolfingToday ? 'Yes.' : 'No.'}
        </h1>
        <p className={styles.subtitle}>
          {isGolfingToday ? (
            <>
              He&apos;s been at{' '}
              <strong className={styles.strongWhite}>
                {todayCourse ? `a golf course (${todayCourse})` : 'a Trump golf club'}
              </strong>{' '}
              today.
              This is his <strong className={styles.strongOrange}>{ordinal(daysGolfed)}</strong> golf
              day in <strong className={styles.strongWhite}>{daysSinceStart} days</strong> of his
              second term.
            </>
          ) : (
            <>
              {eveningVisitLocation && (
                <>
                  He arrived at{' '}
                  {todayCourse
                    ? `a golf course (${todayCourse})`
                    : `one of his golf clubs (${eveningVisitLocation})`}{' '}
                  at or after 3 PM local time today, too late to count as a golf day.{' '}
                </>
              )}
              {subtitleNo && (
                <>
                  Last golf day <strong className={styles.strongOrange}>{subtitleNo}</strong>
                  {lastGolfLocation ? ` (${lastGolfLocation})` : ''}.{' '}
                </>
              )}
              {golfDaysSoFar}
            </>
          )}
        </p>
      </div>

      <aside className={`${styles.right} ${isGolfingToday ? styles.rightYes : ''}`}>
        <Image
          src={statusImage}
          alt={altText}
          className={styles.image}
          width={180}
          height={180}
          sizes="180px"
          priority
          fetchPriority="high"
        />
        <div className={styles.statusRow}>
          {hasMounted && <StatusPulse isGolfing={isGolfingToday} />}
          <span
            className={`${styles.statusLabel} ${isGolfingToday ? styles.statusLabelYes : ''}`}
          >
            {isGolfingToday
              ? 'At a golf club today'
              : eveningVisitLocation
                ? 'Evening visit, not counted'
                : 'No golf day logged today'}
          </span>
        </div>
      </aside>
    </section>
  );
};

export default Hero;
