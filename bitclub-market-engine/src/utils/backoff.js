"use strict";

/** Exponential backoff with full jitter, capped. */
function createBackoff({ base = 1000, max = 30000, factor = 2 } = {}) {
  let attempt = 0;
  return {
    next() {
      const raw = Math.min(max, base * Math.pow(factor, attempt));
      attempt += 1;
      return Math.round(raw / 2 + Math.random() * (raw / 2));
    },
    reset() {
      attempt = 0;
    },
    get attempt() {
      return attempt;
    },
  };
}

module.exports = { createBackoff };
