import { useCallback, useState } from 'react';
import { GetStaticProps } from 'next';
import Navbar from '../components/Navbar';
import LiveTrackerBar from '../components/LiveTrackerBar';
import SEO from '../components/SEO';
import Footer from '../components/Footer';
import layout from '../styles/layout.module.css';
import contentStyles from '../styles/content-page.module.css';
import styles from '../styles/embed.module.css';
import { getStatusData } from '../data/status';
import { calculateGolfStats } from '../utils/statsCalculator';
import { SITE_URL } from '../utils/constants';

interface EmbedProps {
  totalGolfDays: number;
  /** Club visits without golf: evening events and evening arrivals (utils/evidence.ts). */
  clubVisitsWithoutGolf: number;
  estimatedTotalCost: number;
}

export const getStaticProps: GetStaticProps<EmbedProps> = async () => {
  const statusData = getStatusData();
  const stats = calculateGolfStats(statusData.events, statusData.trips);

  return {
    props: {
      totalGolfDays: stats.daysGolfed,
      clubVisitsWithoutGolf: stats.clubDaysNotCounted,
      estimatedTotalCost: stats.totalCost,
    },
  };
};

const IFRAME_CODE = `<iframe
  src="${SITE_URL}/embed/widget/"
  width="360"
  height="220"
  loading="lazy"
  title="Is Trump Golfing Today?"
  style="border:0;border-radius:12px;max-width:100%"
></iframe>`;

const JS_WIDGET_CODE = `<div id="trump-golf-widget"></div>
<script>
(function() {
  fetch('${SITE_URL}/stats.json')
    .then(res => res.json())
    .then(data => {
      const widget = document.getElementById('trump-golf-widget');
      const visits = (data.clubVisitsWithoutGolf || {}).total || 0;
      widget.innerHTML = \`
        <div style="border: 1px solid #333; border-radius: 8px; padding: 15px; max-width: 300px; font-family: sans-serif; background: #1a1a1a; color: #fff;">
          <h3 style="margin: 0 0 10px 0; color: #ffa500;">Trump Golf Tracker</h3>
          <p style="margin: 5px 0;"><strong>\${data.totalGolfDays}</strong> golf days</p>
          <p style="margin: 5px 0;"><strong>\${visits}</strong> club visits without golf</p>
          <p style="margin: 5px 0; color: #aaa;">Est. cost: ~$\${Math.round(data.estimatedTotalCost/1000000)}M</p>
          <a href="${SITE_URL}" style="color: #ffa500; font-size: 0.8rem;">View Full Tracker &rarr;</a>
        </div>
      \`;
    })
    .catch(console.error);
})();
</script>`;

const Embed: React.FC<EmbedProps> = ({ totalGolfDays, clubVisitsWithoutGolf, estimatedTotalCost }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copy = useCallback(async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Clipboard API can fail on insecure contexts or older browsers.
      // Selecting and copying via execCommand is unreliable too — bail
      // silently and let the user copy manually from the visible block.
    }
  }, []);

  return (
    <div className={layout.container}>
      <SEO
        title="Embed Widget | Is Trump Golfing Today?"
        description="Embed the live Trump Golf Tracker on your website with one line of HTML. Shows today's status, total golf days, and taxpayer cost. Free with attribution."
        path="/embed/"
        noindex
      />

      <LiveTrackerBar />
      <Navbar />

      <main className={layout.main}>
        <h1 className={layout.pageTitle}>Embed the Tracker</h1>

        <p className={contentStyles.textBlock}>
          Drop a live, auto-updating Trump Golf Tracker into any blog post,
          newsletter, or sidebar. The widget shows today&apos;s status, total
          golf days, club visits without golf, share of term, and estimated
          taxpayer cost, and links back to the full tracker. Free to use with
          attribution.
        </p>

        <section className={contentStyles.sectionCard}>
          <h2 className={contentStyles.sectionTitle}>1. Iframe (recommended)</h2>
          <p className={contentStyles.textBlock}>
            One line of HTML. Works in any CMS that allows raw HTML or iframes
            (WordPress, Ghost, Substack paid tier, Medium publications, custom
            sites). Auto-updates whenever the source page rebuilds.
          </p>

          <div className={styles.codeBlock}>{IFRAME_CODE}</div>

          <button
            type="button"
            onClick={() => copy('iframe', IFRAME_CODE)}
            className={styles.copyButton}
          >
            {copiedKey === 'iframe' ? '✓ Copied!' : 'Copy iframe code'}
          </button>

          <h3 className={styles.previewHeading}>Live preview</h3>
          <div className={styles.iframePreviewWrap}>
            <iframe
              src="/embed/widget/"
              width={360}
              height={220}
              loading="lazy"
              title="Is Trump Golfing Today? Live preview"
              className={styles.iframePreview}
            />
          </div>
        </section>

        <section className={contentStyles.sectionCard}>
          <h2 className={contentStyles.sectionTitle}>2. JavaScript snippet</h2>
          <p className={contentStyles.textBlock}>
            Renders directly into your page DOM (no iframe). Useful when your
            host blocks iframes or you want to restyle the widget. Pulls fresh
            numbers from <code>{SITE_URL}/stats.json</code> on every page load.
          </p>

          <div className={styles.codeBlock}>{JS_WIDGET_CODE}</div>

          <button
            type="button"
            onClick={() => copy('js', JS_WIDGET_CODE)}
            className={styles.copyButton}
          >
            {copiedKey === 'js' ? '✓ Copied!' : 'Copy JS snippet'}
          </button>

          <h3 className={styles.previewHeading}>Preview</h3>
          <div className={styles.widgetPreview}>
            <h4 className={styles.widgetTitle}>Trump Golf Tracker</h4>
            <p className={styles.widgetText}>
              <strong>{totalGolfDays}</strong> golf days
            </p>
            <p className={styles.widgetText}>
              <strong>{clubVisitsWithoutGolf}</strong> club visits without golf
            </p>
            <p className={styles.widgetTextMuted}>
              Est. cost: ~${Math.round(estimatedTotalCost / 1000000)}M
            </p>
            <span className={styles.widgetLink}>View Full Tracker &rarr;</span>
          </div>
        </section>

        <section className={contentStyles.sectionCard}>
          <h2 className={contentStyles.sectionTitle}>Notes</h2>
          <ul className={contentStyles.textBlock}>
            <li>
              The iframe widget is responsive down to ~280px wide. Set{' '}
              <code>width=&quot;100%&quot;</code> if you want it to fill its
              container.
            </li>
            <li>
              Status updates daily as the source dataset is refreshed. The
              YES/NO answer rolls over at midnight Eastern Time.
            </li>
            <li>
              Attribution is appreciated; please leave the &quot;View live
              tracker&quot; link visible.
            </li>
          </ul>
        </section>

        <Footer current="embed" />
      </main>
    </div>
  );
};

export default Embed;
