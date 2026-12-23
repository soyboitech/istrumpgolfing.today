// scripts/generate-og.ts
//
// Build-time OG image generation. Renders a 1200×630 PNG that mirrors the
// design mock (Mockups.html → og.jsx), with today's numbers baked in. The
// PNG lands at `public/files/og-default.png` so social platforms unfurl
// the current state, not a stale static image.
//
// Resilience: if font fetching or rendering fails (offline build,
// blocked egress, satori/resvg upgrade incompatibility), we log a warning
// and exit 0. The previous PNG (if any) stays in place; the build keeps
// going. OG freshness is desirable but never load-bearing for the build.

import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { getStatusData } from '../data/status';
import { calculateGolfStats, countedGolfDays } from '../utils/statsCalculator';
import { isCountedGolfDay, nonTrumpCourse } from '../utils/evidence';
import { daysInOfficeThrough, formatLocalISO, getEasternTimeDate } from '../utils/dateHelpers';
import { runInstant } from '../utils/runClock';

// satori + @resvg/resvg-js are optional devDependencies. Loaded lazily so
// `npm run generate` doesn't hard-crash before the user runs `npm install`.
type SatoriFn = (
  element: unknown,
  opts: { width: number; height: number; fonts: unknown[] }
) => Promise<string>;
type ResvgCtor = new (svg: string, opts: { fitTo: { mode: 'width'; value: number } }) => {
  render: () => { asPng: () => Buffer };
};

const loadOgDeps = async (): Promise<{ satori: SatoriFn; Resvg: ResvgCtor } | null> => {
  try {
    const [satoriMod, resvgMod] = await Promise.all([import('satori'), import('@resvg/resvg-js')]);
    return {
      satori: (satoriMod.default ?? satoriMod) as SatoriFn,
      Resvg: resvgMod.Resvg as unknown as ResvgCtor,
    };
  } catch {
    return null;
  }
};

const OUT_DIR = path.join(process.cwd(), 'public', 'files');
const OUT_FILE = path.join(OUT_DIR, 'og-default.png');

// Google Fonts CSS API. The OLDER `/css?` endpoint (not `/css2?`) can return
// `format('truetype')` URLs ending in `.ttf` — which is exactly what satori
// wants natively. (Satori's underlying opentype.js parser fails on woff2 with
// "Unsupported OpenType signature wOF2", and the newer `/css2?` only serves
// woff2.) TTF files are ~3-5× larger than woff2, but this is a build-time
// fetch, not runtime — file size doesn't matter.
//
// User-Agent matters: Google sniffs it to decide which format to send. A
// modern browser UA (Chrome, Safari) gets woff2 even from `/css?`. The
// `wget` UA suggests no woff2 support and reliably returns truetype.
const FONT_CSS_URL =
  'https://fonts.googleapis.com/css?family=Inter:500,600,700,900|Merriweather:900';
const UA = 'Wget/1.21.4';

interface FontSpec {
  name: 'Inter' | 'Merriweather';
  data: ArrayBuffer;
  weight: 500 | 600 | 700 | 900;
  style: 'normal';
}

const fetchBuffer = async (url: string, headers: Record<string, string> = {}): Promise<ArrayBuffer> => {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Font fetch failed: ${url} → ${res.status}`);
  return res.arrayBuffer();
};

// Parse @font-face blocks from the CSS. Robust to:
// - Both single and double quotes around `font-family` and `format(...)`
//   (Google Fonts has used both at different times).
// - Variable fonts that declare a weight RANGE (`font-weight: 300 900`).
//   We capture the first number; the file covers the whole range, so
//   weight matching downstream is just a hint to satori.
// - Any font format satori accepts (woff2, woff, ttf, otf, plus the older
//   `woff2-variations` keyword). Different UAs and different fonts get
//   different formats from Google — broadening this prevents one font
//   coming through as woff (e.g. Merriweather under some UAs) from
//   breaking the whole render.
const parseFontCss = (css: string): { family: string; weight: number; url: string }[] => {
  const blocks = css.split('@font-face').slice(1);
  const out: { family: string; weight: number; url: string }[] = [];
  for (const block of blocks) {
    const familyMatch = block.match(/font-family:\s*['"]([^'"]+)['"]/);
    const weightMatch = block.match(/font-weight:\s*(\d+)/);
    const urlMatch = block.match(
      /src:\s*url\(([^)]+)\)\s*format\(['"](?:woff2(?:-variations)?|woff|truetype|opentype)['"]\)/
    );
    if (familyMatch && weightMatch && urlMatch) {
      out.push({
        family: familyMatch[1],
        weight: parseInt(weightMatch[1], 10),
        url: urlMatch[1].replace(/['"]/g, ''),
      });
    }
  }
  return out;
};

const loadFonts = async (): Promise<FontSpec[]> => {
  const cssRes = await fetch(FONT_CSS_URL, { headers: { 'User-Agent': UA } });
  if (!cssRes.ok) throw new Error(`Font CSS fetch failed: ${cssRes.status}`);
  const css = await cssRes.text();
  const parsed = parseFontCss(css);

  // Dedupe by URL per family. Variable fonts produce many @font-face blocks
  // (one per Unicode subset) that all point at the same .woff2 — fetching
  // the file once is plenty.
  const byFamily = new Map<string, { weight: number; url: string }[]>();
  for (const p of parsed) {
    if (p.family !== 'Inter' && p.family !== 'Merriweather') continue;
    const list = byFamily.get(p.family) ?? [];
    if (!list.some((x) => x.url === p.url)) list.push({ weight: p.weight, url: p.url });
    byFamily.set(p.family, list);
  }

  if (!byFamily.get('Inter')?.length || !byFamily.get('Merriweather')?.length) {
    const found = [...byFamily.entries()]
      .map(([k, v]) => `${k}=${v.length}`)
      .join(', ');
    throw new Error(
      `Required font families missing in CSS response (found: ${found || 'none'}). ` +
        `Google Fonts may have changed its CSS shape — inspect ${FONT_CSS_URL}`
    );
  }

  // Cache per URL so we don't re-fetch the same variable-font file 4 times
  // for Inter (one per requested weight).
  const urlCache = new Map<string, ArrayBuffer>();
  const getBuffer = async (url: string): Promise<ArrayBuffer> => {
    const cached = urlCache.get(url);
    if (cached) return cached;
    const data = await fetchBuffer(url);
    urlCache.set(url, data);
    return data;
  };

  const wanted: { family: 'Inter' | 'Merriweather'; weight: 500 | 600 | 700 | 900 }[] = [
    { family: 'Inter', weight: 500 },
    { family: 'Inter', weight: 600 },
    { family: 'Inter', weight: 700 },
    { family: 'Inter', weight: 900 },
    { family: 'Merriweather', weight: 900 },
  ];

  const fonts: FontSpec[] = [];
  for (const w of wanted) {
    const candidates = byFamily.get(w.family)!;
    // Closest-weight pick. For variable fonts there's usually one URL with
    // weight=300 (the lower bound); the file still covers up to 900 so
    // satori renders correctly when we declare weight=900 against it.
    const pick = candidates.reduce((best, cur) =>
      Math.abs(cur.weight - w.weight) < Math.abs(best.weight - w.weight) ? cur : best
    );
    const data = await getBuffer(pick.url);
    fonts.push({ name: w.family, data, weight: w.weight, style: 'normal' });
  }

  return fonts;
};

interface OgStats {
  isGolfingToday: boolean;
  /** Today's course when it is not a Trump property (utils/evidence.ts nonTrumpCourse). */
  todayCourse: string | null;
  daysGolfed: number;
  daysSinceStart: number;
  percentage: string;
  totalCostMillions: string;
  daysSinceLastGolfLabel: string;
  buildDate: string;
}

const computeStats = (): OgStats => {
  const data = getStatusData();
  const stats = calculateGolfStats(data.events, data.trips);

  // Eastern Time calendar date (UTC midnight anchor). A UTC date would turn
  // over at 7-8 PM ET and show tomorrow's answer the evening before.
  const today = getEasternTimeDate(runInstant());
  const todayIso = today.toISOString().split('T')[0];
  const daysSinceStart = daysInOfficeThrough(formatLocalISO(data.termStart), todayIso);

  const isGolfingToday = !!data.events[todayIso] && isCountedGolfDay(data.events[todayIso]);

  const golfDates = countedGolfDays(data.events).map(([d]) => d);
  const lastGolf = golfDates[golfDates.length - 1];
  const daysSinceLastGolf = lastGolf
    ? Math.max(0, Math.floor((today.getTime() - new Date(lastGolf).getTime()) / 86_400_000))
    : null;
  const daysSinceLastGolfLabel =
    daysSinceLastGolf === null
      ? 'none yet'
      : daysSinceLastGolf === 0
        ? 'today'
        : `${daysSinceLastGolf} day${daysSinceLastGolf === 1 ? '' : 's'} ago`;

  return {
    isGolfingToday,
    todayCourse: isGolfingToday ? nonTrumpCourse(data.events[todayIso]) : null,
    daysGolfed: stats.daysGolfed,
    daysSinceStart,
    percentage: ((stats.daysGolfed / daysSinceStart) * 100).toFixed(1),
    totalCostMillions: (stats.totalCost / 1_000_000).toFixed(0),
    daysSinceLastGolfLabel,
    // `today` is UTC midnight on the ET date: format it in UTC, or a build
    // host west of UTC would print the day before.
    buildDate: today.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  };
};

// Satori takes plain object trees (React-element-shaped). Building one by hand
// avoids needing JSX in a node script context.
//
// Auto-inject `display: 'flex'` on every element. Satori only supports
// flexbox — block layout doesn't exist in its world — and it errors out on
// any multi-child element without an explicit display. Defaulting to flex
// here means the template never trips that rule, and overrides (e.g.
// `display: 'none'`) still work because they take precedence in the spread.
//
// Also default `boxSizing: 'border-box'`. Newer satori follows the CSS default
// (content-box), so padding would be added on top of the root's 1200×630
// size and push the header and footer off the canvas.
const el = (
  type: string,
  props: { style?: Record<string, unknown> } & Record<string, unknown>,
  ...children: (object | string | null | false | undefined)[]
) => {
  const style = { display: 'flex', boxSizing: 'border-box', ...(props.style ?? {}) };
  const filtered = children.filter((c) => c !== null && c !== false && c !== undefined);
  return { type, props: { ...props, style, children: filtered } };
};

const buildTemplate = (s: OgStats) => {
  const ORANGE = '#ff7a1a';
  const FAFAFA = '#fafafa';
  const isYes = s.isGolfingToday;
  const headline = isYes ? 'Yes.' : 'No.';
  const headlineColor = isYes ? ORANGE : FAFAFA;
  const soFar = `He has been at his golf clubs during the day on ${s.daysGolfed} of ${s.daysSinceStart} days of his second term.`;
  const subtitle = isYes
    ? `At ${s.todayCourse ? `a golf course (${s.todayCourse})` : 'one of his golf clubs'} today. ${soFar}`
    : `Last golf day: ${s.daysSinceLastGolfLabel}. ${soFar}`;

  return el(
    'div',
    {
      style: {
        width: 1200,
        height: 630,
        background: '#0a0a0a',
        color: FAFAFA,
        padding: 56,
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'Inter',
      },
    },
    // Top accent bar
    el('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 0,
        background: isYes ? ORANGE : 'linear-gradient(90deg, #ff7a1a, #fb923c)',
      },
    }),
    // Header row
    el(
      'div',
      {
        style: {
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
        },
      },
      el(
        'div',
        {
          style: {
            fontSize: 18,
            color: '#888',
            letterSpacing: 2,
            textTransform: 'uppercase',
            fontWeight: 600,
          },
        },
        'istrumpgolfing.today'
      ),
      el(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 16,
            color: isYes ? ORANGE : '#888',
            fontWeight: isYes ? 600 : 400,
          },
        },
        el('div', {
          style: {
            width: 10,
            height: 10,
            borderRadius: 99,
            background: isYes ? ORANGE : '#22c55e',
          },
        }),
        isYes ? 'AT A GOLF CLUB TODAY' : `UPDATED · ${s.buildDate.toUpperCase()}`
      )
    ),
    // Eyebrow
    el(
      'div',
      {
        style: {
          fontSize: 26,
          color: '#888',
          letterSpacing: 1.2,
          textTransform: 'uppercase',
          marginTop: 8,
        },
      },
      'Is Trump golfing today?'
    ),
    // Headline
    el(
      'div',
      {
        style: {
          fontFamily: 'Merriweather',
          fontSize: 240,
          fontWeight: 900,
          lineHeight: 1,
          letterSpacing: -8,
          marginTop: 0,
          marginBottom: 8,
          color: headlineColor,
        },
      },
      headline
    ),
    // Subtitle
    el(
      'div',
      {
        style: {
          fontSize: 26,
          color: '#cfcfcf',
          lineHeight: 1.4,
          maxWidth: 980,
        },
      },
      subtitle
    ),
    // Footer stats row
    el(
      'div',
      {
        style: {
          position: 'absolute',
          left: 56,
          right: 56,
          bottom: 48,
          display: 'flex',
          justifyContent: 'space-between',
          paddingTop: 24,
          borderTop: '1px solid #1a1a1a',
        },
      },
      // Golf days
      el(
        'div',
        { style: { display: 'flex', flexDirection: 'column' } },
        el(
          'div',
          {
            style: {
              fontSize: 14,
              color: '#888',
              letterSpacing: 1,
              textTransform: 'uppercase',
              fontWeight: 600,
            },
          },
          'Golf days'
        ),
        el(
          'div',
          { style: { fontSize: 38, fontWeight: 900, marginTop: 4 } },
          String(s.daysGolfed)
        )
      ),
      // Share of term
      el(
        'div',
        { style: { display: 'flex', flexDirection: 'column' } },
        el(
          'div',
          {
            style: {
              fontSize: 14,
              color: '#888',
              letterSpacing: 1,
              textTransform: 'uppercase',
              fontWeight: 600,
            },
          },
          'Share of term'
        ),
        el(
          'div',
          { style: { fontSize: 38, fontWeight: 900, marginTop: 4 } },
          `${s.percentage}%`
        )
      ),
      // Cost
      el(
        'div',
        { style: { display: 'flex', flexDirection: 'column' } },
        el(
          'div',
          {
            style: {
              fontSize: 14,
              color: '#888',
              letterSpacing: 1,
              textTransform: 'uppercase',
              fontWeight: 600,
            },
          },
          'Cost'
        ),
        el(
          'div',
          { style: { fontSize: 38, fontWeight: 900, marginTop: 4, color: ORANGE } },
          `~$${s.totalCostMillions}M`
        )
      )
    )
  );
};

const main = async () => {
  try {
    const deps = await loadOgDeps();
    if (!deps) {
      console.warn(
        '[og] skipped — satori / @resvg/resvg-js not installed. Run `npm install` to enable dynamic OG image generation.'
      );
      return;
    }
    const { satori, Resvg } = deps;

    const stats = computeStats();
    const fonts = await loadFonts();
    const template = buildTemplate(stats);

    const svg = await satori(template, {
      width: 1200,
      height: 630,
      fonts,
    });

    const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();

    await mkdir(OUT_DIR, { recursive: true });
    await writeFile(OUT_FILE, png);

    console.log(
      `[og] wrote ${path.relative(process.cwd(), OUT_FILE)} (${(png.length / 1024).toFixed(1)} KB) — ${stats.isGolfingToday ? 'YES' : 'NO'} day, ${stats.daysGolfed}/${stats.daysSinceStart} (${stats.percentage}%)`
    );
  } catch (err) {
    console.warn(
      `[og] skipped — ${err instanceof Error ? err.message : String(err)}\n[og] previous og-default.png (if any) is unchanged; build continues.`
    );
  }
};

void main();
