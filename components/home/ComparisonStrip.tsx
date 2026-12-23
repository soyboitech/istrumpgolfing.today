// components/home/ComparisonStrip.tsx
import Link from 'next/link';
import styles from '../../styles/comparisonStrip.module.css';
import { HISTORICAL_GOLF_ROWS, MEASURE_NOTE, golfPercentage } from '../../data/presidentialStats';

interface ComparisonStripProps {
  trumpTerm2Pct: string;
}

interface Row {
  name: string;
  pct: number;
  color: string;
  primary?: boolean;
}

const ComparisonStrip = ({ trumpTerm2Pct }: ComparisonStripProps) => {
  const historicalRows: Row[] = HISTORICAL_GOLF_ROWS.map((r) => ({
    name: r.popupLabel,
    pct: parseFloat(golfPercentage(r, 1)),
    color: r.popupLabel === 'Trump (Term 1)' ? '#fb923c' : '#5b5750',
  }));

  const rows: Row[] = [
    {
      name: 'Trump (Term 2, in progress)',
      pct: parseFloat(trumpTerm2Pct),
      color: '#ff7a1a',
      primary: true,
    },
    ...historicalRows,
  ];

  // Use the largest value as 100% so even small percentages remain visible.
  const maxPct = Math.max(...rows.map((r) => r.pct), 1);

  return (
    <section className={styles.strip} aria-labelledby="comparison-strip-title">
      <div className={styles.header}>
        <h2 id="comparison-strip-title" className={styles.title}>
          Golf as a share of days in office
        </h2>
        <Link href="/comparison/" className={styles.fullLink}>
          full comparison →
        </Link>
      </div>

      <div className={styles.rows} role="list">
        {rows.map((row) => (
          <div
            key={row.name}
            className={`${styles.row} ${row.primary ? styles.rowPrimary : ''}`}
            role="listitem"
          >
            <span className={styles.name}>{row.name}</span>
            <div className={styles.track} aria-hidden="true">
              <div
                className={styles.fill}
                style={{ width: `${(row.pct / maxPct) * 100}%`, background: row.color }}
              />
            </div>
            <span className={styles.value}>{row.pct}%</span>
          </div>
        ))}
      </div>
      <p className={styles.note}>{MEASURE_NOTE}</p>
    </section>
  );
};

export default ComparisonStrip;
