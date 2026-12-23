// components/Navbar.tsx
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import styles from '../styles/nav.module.css';

const MOBILE_MENU_ID = 'mobile-menu';

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);

  const toggleMenu = useCallback(() => setIsOpen((v) => !v), []);
  const closeMenu = useCallback(() => setIsOpen(false), []);

  // Esc-to-close while the menu is open.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, closeMenu]);

  // Lock body scroll while the overlay menu is open.
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  return (
    <nav className={styles.navbar} aria-label="Main navigation">
      <div className={styles.navContent}>
        <Link href="/" className={styles.navLogo} onClick={closeMenu}>
          IS TRUMP GOLFING?
        </Link>

        <div className={styles.navLinks}>
          <Link href="/comparison/" className={styles.navLink}>
            Comparison
          </Link>
          <Link href="/cost-breakdown/" className={styles.navLink}>
            Cost Breakdown
          </Link>
          <Link href="/embed/" className={styles.navLink}>
            Embed
          </Link>
          <Link href="/about/" className={styles.navLink}>
            About
          </Link>
        </div>

        <button
          className={`${styles.hamburger}${isOpen ? ' ' + styles.hamburgerOpen : ''}`}
          onClick={toggleMenu}
          aria-label="Toggle menu"
          aria-expanded={isOpen}
          aria-controls={MOBILE_MENU_ID}
          type="button"
        >
          <span className={styles.hamburgerLine} />
          <span className={styles.hamburgerLine} />
          <span className={styles.hamburgerLine} />
        </button>

        <div
          id={MOBILE_MENU_ID}
          className={`${styles.mobileMenu}${isOpen ? ' ' + styles.mobileMenuOpen : ''}`}
          aria-hidden={!isOpen}
        >
          <div className={styles.mobileMenuLinks}>
            <Link href="/comparison/" className={styles.mobileMenuLink} tabIndex={isOpen ? 0 : -1} onClick={closeMenu}>
              Comparison
            </Link>
            <Link href="/cost-breakdown/" className={styles.mobileMenuLink} tabIndex={isOpen ? 0 : -1} onClick={closeMenu}>
              Cost Breakdown
            </Link>
            <Link href="/embed/" className={styles.mobileMenuLink} tabIndex={isOpen ? 0 : -1} onClick={closeMenu}>
              Embed
            </Link>
            <Link href="/about/" className={styles.mobileMenuLink} tabIndex={isOpen ? 0 : -1} onClick={closeMenu}>
              About
            </Link>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
