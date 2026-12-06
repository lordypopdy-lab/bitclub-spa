/**
 * walletCrypto.js
 * AES-256-GCM authenticated encryption for wallet private keys.
 *
 * Encrypted format stored in DB:  "<iv_hex>:<authTag_hex>:<ciphertext_hex>"
 *
 * The decrypt function transparently handles legacy plaintext keys so that
 * existing wallets remain readable until they are re-encrypted by the
 * migration script.
 */

const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";
const KEY_ENV   = "WALLET_ENCRYPTION_KEY";

/** Returns a 32-byte Buffer from the hex env var, throwing clearly if missing. */
function getKey() {
  const hex = process.env[KEY_ENV];
  if (!hex || hex.length !== 64) {
    throw new Error(
      `${KEY_ENV} must be set to a 64-character hex string (32 bytes). ` +
      `Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
    );
  }
  return Buffer.from(hex, "hex");
}

/**
 * Encrypts a private key string.
 * @param {string} plaintext  — raw private key (hex string or WIF)
 * @returns {string}          — "<iv>:<authTag>:<ciphertext>" all hex
 */
function encryptKey(plaintext) {
  const key = getKey();
  const iv  = crypto.randomBytes(12); // 96-bit IV recommended for GCM
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts a stored private key.
 * Falls back gracefully for legacy plaintext keys (pre-migration).
 * @param {string} stored  — either encrypted "<iv>:<authTag>:<ct>" or legacy plaintext
 * @returns {string}       — the original private key string
 */
function decryptKey(stored) {
  if (!stored) return null;

  // Detect encrypted format: three colon-separated hex segments
  const parts = stored.split(":");
  if (parts.length === 3) {
    try {
      const key     = getKey();
      const iv      = Buffer.from(parts[0], "hex");
      const authTag = Buffer.from(parts[1], "hex");
      const ct      = Buffer.from(parts[2], "hex");

      const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);

      const decrypted = Buffer.concat([decipher.update(ct), decipher.final()]);
      return decrypted.toString("utf8");
    } catch {
      // If decryption fails it may still be a legacy key — fall through
    }
  }

  // Legacy plaintext key — return as-is (will be re-encrypted on next access
  // once the migration script has run, or we just leave migration to the script)
  return stored;
}

/**
 * Returns true if the stored value is already encrypted.
 */
function isEncrypted(stored) {
  if (!stored) return false;
  const parts = stored.split(":");
  if (parts.length !== 3) return false;
  // All three parts must be valid hex strings of reasonable length
  return parts.every((p) => /^[0-9a-f]+$/i.test(p));
}

module.exports = { encryptKey, decryptKey, isEncrypted };
