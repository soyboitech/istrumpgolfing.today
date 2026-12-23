// components/home/EmbedCallout.tsx
//
// Homepage callout encouraging blogs/newsletters/forums to drop the live
// tracker into their pages. The iframe one-liner is right there with a
// copy button and a working preview — zero friction from "I'd embed this"
// to a working snippet on the user's site.
//
// Distribution loop: every embed becomes a backlink that drives traffic
// back to the main site whenever the YES/NO state changes.

import Link from 'next/link';
import { useCallback, useState } from 'react';
import styles from '../../styles/embedCallout.module.css';
import { SITE_URL } from '../../utils/constants';

const IFRAME_CODE = `<iframe src="${SITE_URL}/embed/widget/" width="360" height="220" loading="lazy" title="Is Trump Golfing Today?" style="border:0;border-radius:12px;max-width:100%"></iframe>`;

const EmbedCallout = () => {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(IFRAME_CODE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API can fail on insecure contexts. The code is visible
      // in the block below — user can copy manually.
    }
  }, []);

  return (
    <section className={styles.section} aria-labelledby="embed-callout-heading">
      <h2 id="embed-callout-heading" className={styles.heading}>
        Run a blog or newsletter? Embed this tracker.
      </h2>
      <p className={styles.subhead}>
        One line of HTML. Auto-updates daily with the latest status, total
        golf days, and taxpayer cost.
      </p>

      <div className={styles.codeRow}>
        <pre className={styles.code}>{IFRAME_CODE}</pre>
        <button
          type="button"
          onClick={handleCopy}
          className={styles.copyButton}
          data-status={copied ? 'copied' : 'idle'}
          aria-live="polite"
        >
          {copied ? '✓ Copied' : 'Copy embed code'}
        </button>
      </div>

      <p className={styles.previewLabel}>Live preview</p>
      <div className={styles.previewWrap}>
        <iframe
          src="/embed/widget/"
          width={360}
          height={220}
          loading="lazy"
          title="Is Trump Golfing Today? Live preview"
          className={styles.preview}
        />
      </div>

      <Link href="/embed/" className={styles.morelink}>
        Other embed options &rarr;
      </Link>
    </section>
  );
};

export default EmbedCallout;
