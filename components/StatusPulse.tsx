// components/StatusPulse.tsx
import styles from '../styles/Home.module.css';

interface StatusPulseProps {
  isGolfing: boolean;
}

const StatusPulse = ({ isGolfing }: StatusPulseProps) => (
  <span
    aria-hidden="true"
    className={`${styles.statusPulse} ${isGolfing ? styles.statusPulseYes : styles.statusPulseNo}`}
  />
);

export default StatusPulse;
