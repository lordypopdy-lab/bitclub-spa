"use strict";

/** Compact volume string, e.g. 292270000 -> "292.27M" (frontend `vol` field). */
function formatVolume(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return n.toFixed(2);
}

/** Keep meaningful precision for both 77469.99 and 0.000004432. */
function toPrice(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (n === 0) return 0;
  const abs = Math.abs(n);
  if (abs >= 1000) return Number(n.toFixed(2));
  if (abs >= 1) return Number(n.toFixed(4));
  if (abs >= 0.01) return Number(n.toFixed(5));
  return Number(n.toPrecision(4));
}

function toChange(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
}

/** EUR-ish fiat mirror used by the frontend `fiat` column. */
const FIAT_RATE = 0.861;
const toFiat = (price) => toPrice(Number(price || 0) * FIAT_RATE);

module.exports = { formatVolume, toPrice, toChange, toFiat, FIAT_RATE };
