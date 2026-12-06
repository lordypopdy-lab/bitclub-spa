const jwt = require("jsonwebtoken");

/**
 * requireAuth — verifies the JWT cookie and attaches { id, email, name }
 * to req.user. Returns 401 on missing/invalid/expired token.
 */
const requireAuth = (req, res, next) => {
  const token = req.cookies?.token;

  if (!token) {
    return res.status(401).json({ error: "Authentication required." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: decoded.id, email: decoded.email, name: decoded.name };
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired session. Please log in again." });
  }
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

module.exports = { requireAuth, requireSelf };
