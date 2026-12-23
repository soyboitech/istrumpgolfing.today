// components/home/ShareButtons.tsx
import { useCallback, useState } from 'react';
import styles from '../../styles/Home.module.css';
import { OBAMA_GOLF_PCT as OBAMA_PCT } from '../../data/presidentialStats';

// Trump's figure counts days at his golf clubs; Obama's counts rounds of golf,
// which, at rarely more than one a day, is close to days with golf. The share
// text words each accordingly. The quote is Trump's, August 2016 (see
// TRUMP_GOLF_PROMISE in data/presidentialStats.ts).

interface ShareButtonsProps {
  percentage: string;
  daysGolfed: number;
  totalCost: number;
}

// Path to the build-time-generated OG image (see scripts/generate-og.ts).
// Re-using the same artifact keeps "what you copy" identical to "what shows
// in social unfurls" — no second renderer to keep in sync.
const SHARE_IMAGE_PATH = '/files/og-default.png';

type CopyStatus = 'idle' | 'copied' | 'downloaded' | 'error';

const ShareButtons = ({ percentage, daysGolfed, totalCost }: ShareButtonsProps) => {
  const totalMillionsRounded = (totalCost / 1000000).toFixed(0);
  const tweetText = `Trump has been at one of his golf clubs during the day on ${percentage}% of his days in office; Obama played golf on about ${OBAMA_PCT}% of his. In 2016 Trump said he was "not going to have time to go play golf." ${daysGolfed} golf days and ~$${totalMillionsRounded}M in estimated taxpayer costs so far.`;
  const blueskyText = `Trump has been at one of his golf clubs during the day on ${percentage}% of his days in office; Obama played golf on about ${OBAMA_PCT}% of his. ${daysGolfed} golf days and ~$${totalMillionsRounded}M in estimated taxpayer costs. Track it: https://istrumpgolfing.today`;

  const twitterUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent('https://istrumpgolfing.today')}`;
  const blueskyUrl = `https://bsky.app/intent/compose?text=${encodeURIComponent(blueskyText)}`;
  const redditUrl = `https://www.reddit.com/submit?url=${encodeURIComponent('https://istrumpgolfing.today')}&title=${encodeURIComponent("Is Trump Golfing Today? His golf-club days, from the president's public schedule and independent reports")}`;

  const [copyStatus, setCopyStatus] = useState<CopyStatus>('idle');

  const flashStatus = useCallback((next: Exclude<CopyStatus, 'idle'>) => {
    setCopyStatus(next);
    window.setTimeout(() => setCopyStatus('idle'), 2200);
  }, []);

  const handleCopyImage = useCallback(async () => {
    try {
      const res = await fetch(SHARE_IMAGE_PATH, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`fetch ${SHARE_IMAGE_PATH} → ${res.status}`);
      const blob = await res.blob();

      // Preferred: copy directly to the OS clipboard. Requires a secure
      // context, user-gesture, and ClipboardItem support (Chrome, Edge,
      // Firefox 126+, Safari 13.1+ for image/png). When any of those fail,
      // fall through to a download — the user still gets the file.
      const ClipboardItemCtor =
        typeof window !== 'undefined' ? (window as unknown as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem : undefined;
      if (ClipboardItemCtor && navigator.clipboard?.write) {
        try {
          await navigator.clipboard.write([
            new ClipboardItemCtor({ [blob.type || 'image/png']: blob }),
          ]);
          flashStatus('copied');
          return;
        } catch {
          // fall through to download
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'istrumpgolfing-today.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      flashStatus('downloaded');
    } catch {
      flashStatus('error');
    }
  }, [flashStatus]);

  const copyLabel =
    copyStatus === 'copied'
      ? 'Copied!'
      : copyStatus === 'downloaded'
        ? 'Downloaded'
        : copyStatus === 'error'
          ? 'Try again'
          : 'Copy as image';

  return (
    <div className={styles.shareButtons}>
      <p className={styles.shareText}>Share this tracker:</p>
      <div className={styles.shareButtonGroup}>
        <button
          type="button"
          onClick={handleCopyImage}
          className={`${styles.shareButton} ${styles.shareButtonPrimary}`}
          aria-label="Copy the tracker card as an image"
          aria-live="polite"
          data-status={copyStatus}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="9" cy="9" r="2" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
          {copyLabel}
        </button>
        <a
          href={twitterUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.shareButton}
          aria-label="Share on Twitter"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
          Twitter
        </a>
        <a
          href={blueskyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.shareButton}
          aria-label="Share on Bluesky"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.206-.659-.298-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8Z" />
          </svg>
          Bluesky
        </a>
        <a
          href={redditUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.shareButton}
          aria-label="Share on Reddit"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.248 0-.688-.56-1.25-1.25-1.25zm5.5 0c-.687 0-1.25.562-1.25 1.25 0 .687.563 1.248 1.25 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z" />
          </svg>
          Reddit
        </a>
      </div>
    </div>
  );
};

export default ShareButtons;
