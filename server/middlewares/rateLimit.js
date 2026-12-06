const rateLimit = require("express-rate-limit");

// ─── News endpoint ───────────────────────────────────────────────────────────
const newsLimiter = rateLimit({
  windowMs: 60 * 1000,   // 1 minute
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Slow down." },
});

// ─── Auth endpoints (login / register / OTP) ─────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Try again in 15 minutes." },
  skipSuccessfulRequests: false,
});

// ─── OTP-specific — tighter window ───────────────────────────────────────────
const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,  // 10 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many OTP requests. Try again in 10 minutes." },
});

// ─── Sensitive mutations (password change, PIN, KYC) ─────────────────────────
const sensitiveLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,  // 1 hour
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many sensitive requests. Try again in an hour." },
});

// ─── Wallet operations ────────────────────────────────────────────────────────
const walletLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1 minute
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many wallet requests. Slow down." },
});

module.exports = { newsLimiter, authLimiter, otpLimiter, sensitiveLimiter, walletLimiter };
