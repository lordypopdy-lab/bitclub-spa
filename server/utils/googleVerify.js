/**
 * Google ID token verification (server-side).
 *
 * Uses Google's official tokeninfo endpoint:
 *   GET https://oauth2.googleapis.com/tokeninfo?id_token=<JWT>
 *
 * The endpoint verifies Google's signature, audience and expiry for us.
 * We additionally enforce:
 *   - aud matches our OAuth client id
 *   - iss is Google
 *   - token is not expired (Google's endpoint also 400s on expired
 *     tokens; we double-check defensively)
 *   - email_verified is true
 *
 * @param {string} idToken — the raw credential JWT from Google Identity Services
 * @returns {Promise<{email, name, picture, sub}|null>} verified payload or null
 */
async function verifyGoogleIdToken(idToken) {
  if (!idToken || typeof idToken !== "string" || idToken.length > 4096) {
    return null;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured on the server.");
  }

  const url =
    "https://oauth2.googleapis.com/tokeninfo?id_token=" +
    encodeURIComponent(idToken);

  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });

  if (!res.ok) {
    // 400 => invalid/expired token (Google validates expiry itself)
    return null;
  }

  let payload;
  try {
    payload = await res.json();
  } catch (_) {
    return null;
  }

  // Audience must be our own OAuth client
  if (payload.aud !== clientId) return null;

  // Issuer must be Google
  const issOk =
    payload.iss === "accounts.google.com" || payload.iss === "https://accounts.google.com";
  if (!issOk) return null;

  // Must not be expired.
  // Prefer Google's own server time (HTTP Date response header) over the
  // local clock: a skewed machine clock must not reject valid tokens, and
  // Google's endpoint already rejects genuinely expired tokens.
  const headerDate = Date.parse(res.headers.get("date") || "") / 1000;
  const now = Number.isFinite(headerDate) && headerDate > 0
    ? headerDate
    : Math.floor(Date.now() / 1000);
  if (!payload.exp || Number(payload.exp) < now) return null;

  // Email must be verified by Google
  if (payload.email_verified !== "true" && payload.email_verified !== true) {
    return null;
  }

  if (!payload.email) return null;

  return {
    sub:      payload.sub,
    email:    String(payload.email).toLowerCase(),
    name:     payload.name || payload.email.split("@")[0],
    picture:  payload.picture || "",
  };
}

module.exports = { verifyGoogleIdToken };
