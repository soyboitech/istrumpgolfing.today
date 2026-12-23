import { describe, it, expect, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Widget from '../pages/embed/widget';
import Embed from '../pages/embed';

// next/head renders nothing outside a Next.js document.
vi.mock('next/head', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));

/** Visible text of server-rendered HTML. */
const text = (html: string): string =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');

// The counts of December 9, 2026.
const widget = (clubVisitsWithoutGolf: number): string =>
  text(
    renderToStaticMarkup(
      <Widget
        events={{}}
        termStart={{ year: 2025, month: 1, day: 20 }}
        daysGolfed={161}
        clubVisitsWithoutGolf={clubVisitsWithoutGolf}
        totalCost={140_000_000}
        daysSinceStart={689}
        buildTodayIso="2026-12-09"
        percentage="23.4"
      />
    )
  );

describe('the embedded widget', () => {
  it('gives both counts: golf days, and the club visits without golf beside them', () => {
    const shown = widget(23);
    expect(shown).toContain('161 golf days');
    expect(shown).toContain('+23 club visits without golf');
    // The share of the term is the golf days' share: the visits are not added in.
    expect(shown).toContain('23.4% of term');
    expect(shown).toContain('~$140M est. cost');
  });

  it('reads right for one visit, and leaves the figure out when there are none', () => {
    expect(widget(1)).toContain('+1 club visit without golf');
    expect(widget(0)).not.toContain('club visit');
    expect(widget(0)).toContain('161 golf days·23.4% of term');
  });
});

describe('the embed page', () => {
  const page = text(
    renderToStaticMarkup(<Embed totalGolfDays={161} clubVisitsWithoutGolf={23} estimatedTotalCost={140_000_000} />)
  );

  it('shows both counts in the snippet preview', () => {
    expect(page).toContain('161 golf days');
    expect(page).toContain('23 club visits without golf');
  });

  it('gives a snippet that reads both counts from stats.json', () => {
    expect(page).toContain('const visits = (data.clubVisitsWithoutGolf || {}).total || 0;');
    expect(page).toContain('<strong>${visits}</strong> club visits without golf');
    expect(page).toContain('<strong>${data.totalGolfDays}</strong> golf days');
  });
});
