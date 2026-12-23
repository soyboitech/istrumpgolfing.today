// components/SEO.tsx
import Head from 'next/head';
import { SITE_URL, SITE_NAME, DEFAULT_OG_IMAGE } from '../utils/constants';
import statsJson from '../public/stats.json';

interface SEOProps {
  title: string;
  description?: string;
  image?: string;
  path?: string;
  keywords?: string;
  noindex?: boolean;
}

// State-aware favicon: the bold serif period from the headline. White on
// NO days, orange on YES days. State is decided at build time from
// stats.json — not on the client — so there's no flicker and no hydration
// mismatch. The daily Cloudflare rebuild keeps this current; a YES day
// flipping mid-day picks up on the next deploy.
const FAV_BASE = '/files/fav';
const FAV_VARIANT = statsJson.isGolfingToday ? 'favicon-yes' : 'favicon';
const FAV_SVG = `${FAV_BASE}/${FAV_VARIANT}.svg`;
const FAV_PNG = (size: 16 | 32 | 48 | 180 | 512) => `${FAV_BASE}/${FAV_VARIANT}-${size}.png`;

const SEO: React.FC<SEOProps> = ({
  title,
  description = "Is Trump golfing today? His golf-club days this term, from the president's public schedule and independent reports, with an estimate of the taxpayer cost.",
  image = DEFAULT_OG_IMAGE,
  path = "/",
  keywords = "is Trump golfing today, Trump golf tracker, Trump golf today, presidential golf count, Trump golf trips, taxpayer cost golf, Trump golfing, how many times has Trump golfed, Trump golf cost taxpayers, Trump golf frequency, Trump vacation days, presidential golf trips 2025, Trump Mar-a-Lago golf, how often does Trump golf, Trump golf schedule today",
  noindex = false,
}) => {
  // FIX: Ensure path ends with a slash if it's not the root,
  // because trailingSlash: true is set in next.config.js.
  // This prevents canonical URL mismatches (e.g., /about vs /about/).
  const cleanPath = path === '/' ? path : path.replace(/\/$/, '') + '/';
  const url = `${SITE_URL}${cleanPath}`;

  // Ensure OG image is always an absolute URL
  const absoluteImage = image.startsWith('http') ? image : `${SITE_URL}${image}`;

  return (
    <Head>
      <title>{title}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="description" content={description} />
      <meta name="keywords" content={keywords} />
      <link rel="canonical" href={url} />

      {/* Crawling behavior */}
      <meta name="robots" content={noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"} />
      <meta name="googlebot" content={noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"} />
      <meta name="bingbot" content={noindex ? "noindex, nofollow" : "index, follow"} />

      {/* Favicons — state-aware (white period on NO days, orange on YES).
          Modern browsers prefer the SVG; PNGs cover older browsers and the
          iOS home-screen / Android manifest icons. */}
      <link rel="icon" type="image/svg+xml" href={FAV_SVG} />
      <link rel="icon" type="image/png" sizes="32x32" href={FAV_PNG(32)} />
      <link rel="icon" type="image/png" sizes="16x16" href={FAV_PNG(16)} />
      <link rel="icon" type="image/png" sizes="48x48" href={FAV_PNG(48)} />
      <link rel="apple-touch-icon" sizes="180x180" href={FAV_PNG(180)} />

      {/* Open Graph */}
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:locale" content="en_US" />
      <meta property="og:url" content={url} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={absoluteImage} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={title} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content="@istrumpgolfing_" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={absoluteImage} />
      <meta name="twitter:image:alt" content={title} />
    </Head>
  );
};

export default SEO;
