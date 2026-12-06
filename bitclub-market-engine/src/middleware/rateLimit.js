"use strict";

/** Tiny in-memory sliding-window limiter (no dependency, Redis-swappable). */
function rateLimit({ windowMs = 60000, max = 300 } = {}) {
  const hits = new Map();

  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    hits.forEach((list, key) => {
      const kept = list.filter((t) => t > cutoff);
      if (kept.length) hits.set(key, kept);
      else hits.delete(key);
    });
  }, windowMs).unref();

  return (req, res, next) => {
    const key = req.ip;
    const now = Date.now();
    const list = (hits.get(key) || []).filter((t) => t > now - windowMs);
    list.push(now);
    hits.set(key, list);
    if (list.length > max) return res.status(429).json({ error: "Too many requests" });
    next();
  };
}

module.exports = rateLimit;
