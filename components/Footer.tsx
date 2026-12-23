// components/Footer.tsx
import Link from 'next/link';
import Image from 'next-image-export-optimizer';
import styles from '../styles/footer.module.css';

type FooterPage = 'home' | 'comparison' | 'cost-breakdown' | 'embed' | 'about';

const FOOTER_LINKS: { key: FooterPage; href: string; label: string }[] = [
  { key: 'home', href: '/', label: 'Home' },
  { key: 'comparison', href: '/comparison/', label: 'Trump vs Obama Golf Comparison' },
  { key: 'cost-breakdown', href: '/cost-breakdown/', label: 'Taxpayer Cost Breakdown' },
  { key: 'embed', href: '/embed/', label: 'Embed Widget' },
  { key: 'about', href: '/about/', label: 'About' },
];

interface FooterProps {
  /** Which page is rendering the footer; that link is omitted from the list. */
  current?: FooterPage;
  /** Whether to show the full footer with disclaimer and social (only on home page). */
  variant?: 'full' | 'minimal';
}

const Footer: React.FC<FooterProps> = ({ current, variant = 'minimal' }) => {
  const links = current ? FOOTER_LINKS.filter((l) => l.key !== current) : FOOTER_LINKS;

  return (
    <footer className={styles.footer}>
      <nav className={styles.footerLinks} aria-label="Footer navigation">
        {links.map((link) => (
          <Link key={link.key} href={link.href} className={styles.footerLink}>
            {link.label}
          </Link>
        ))}
      </nav>

      {variant === 'full' && (
        <>
          <p className={styles.disclaimer}>
            This data is produced with publicly available information and is not authorized or
            endorsed by any political organization.
          </p>

          <p className={styles.disclaimer}>
            Need to get ahold of me?{' '}
            <a href="mailto:mail@istrumpgolfing.today" className={styles.contactLink}>
              mail@istrumpgolfing.today
            </a>
          </p>

          <div className={styles.socialLink}>
            <a
              href="https://bsky.app/profile/istrumpgolfing.today"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Follow me on Bluesky"
            >
              <Image
                src="/files/icons/bluesky.svg"
                className={styles.socialIcon}
                alt="Bluesky"
                width={24}
                height={24}
              />
            </a>
            <a
              href="https://x.com/istrumpgolfing_"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Follow me on X"
            >
              <Image
                src="/files/icons/x.svg"
                className={styles.socialIcon}
                alt="X"
                width={24}
                height={24}
              />
            </a>
          </div>
        </>
      )}

      <p className={styles.otherProject}>
        Concerned about privacy and surveillance?{' '}
        <a
          href="https://soyboi.tech"
          target="_blank"
          rel="noopener noreferrer"
          className={styles.otherProjectLink}
        >
          Check out my other project
        </a>
      </p>
    </footer>
  );
};

export default Footer;
