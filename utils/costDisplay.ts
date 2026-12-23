// utils/costDisplay.ts
//
// How cost estimates are shown. The model has nothing like the accuracy of
// its unrounded sums, so every total or subtotal on the site is rounded the
// same way. Kept apart from utils/costs.ts so components can format figures
// without pulling in the cost model.

/** Round to the nearest $5M (or $1M below $20M) for display. */
export const roundForDisplay = (amount: number): number => {
  const step = amount >= 20_000_000 ? 5_000_000 : 1_000_000;
  return Math.round(amount / step) * step;
};

/**
 * A total or subtotal as the site shows it: "$140M", "$17M", "$0", or
 * "under $1M" for an amount that would otherwise round to nothing.
 */
export const formatRoundedCost = (amount: number): string => {
  if (amount <= 0) return '$0';
  const rounded = roundForDisplay(amount);
  return rounded === 0 ? 'under $1M' : `$${rounded / 1_000_000}M`;
};
