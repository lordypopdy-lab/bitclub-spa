const jwt = require("jsonwebtoken");
const User = require("../models/user");

/**
 * requireAuth — verifies the JWT cookie and attaches { id, email, name, role }
 * to req.user. Returns 401 on missing/invalid/expired token.
 */
const requireAuth = async (req, res, next) => {
  const token = req.cookies?.token;

  if (!token) {
    return res.status(401).json({ error: "Authentication required." });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired session. Please log in again." });
  }

  // Load the live user record so role changes / disabled accounts take
  // effect immediately, even inside the 7-day token lifetime.
  try {
    const user = await User.findOne(
      { email: decoded.email },
      { role: 1, name: 1 }
    );

    req.user = {
      id: decoded.id,
      email: decoded.email,
      name: user?.name || decoded.name,
      role: user?.role || "user",
    };
    next();
  } catch (err) {
    return res.status(500).json({ error: "Server error." });
  }
};

/**
 * requireAdmin — must come after requireAuth.
 * Grants access only when the authenticated user has role "admin",
 * or their email is listed in the ADMIN_EMAILS env var (bootstrap path
 * for the first admin before any DB role is assigned).
 */
const requireAdmin = (req, res, next) => {
  const adminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const email = (req.user?.email || "").toLowerCase();

  if (req.user?.role === "admin" || (email && adminEmails.includes(email))) {
    return next();
  }

  return res.status(403).json({ error: "Administrator access required." });
};

/**
 * requireSelf — must come after requireAuth.
 * Ensures the email in the request body matches the authenticated user.
 * Prevents one user from reading/writing another user's data.
 */
const requireSelf = (req, res, next) => {
  const bodyEmail = req.body?.email;

  if (!bodyEmail) {
    return res.status(400).json({ error: "Email is required." });
  }

  if (bodyEmail.toLowerCase() !== req.user.email.toLowerCase()) {
    return res.status(403).json({ error: "Access denied." });
  }

  next();
};

module.exports = { requireAuth, requireSelf, requireAdmin };
