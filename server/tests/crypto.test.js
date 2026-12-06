const test = require("node:test");
const assert = require("node:assert");

process.env.WALLET_ENCRYPTION_KEY =
  "a".repeat(64); // 32 bytes hex — test-only key

const { hashPassword, comparePassword } = require("../helpers/auth");
const { encryptKey, decryptKey, isEncrypted } = require("../utils/walletCrypto");

test("bcrypt: hash/compare roundtrip", async () => {
  const hash = await hashPassword("correct horse");
  assert.notStrictEqual(hash, "correct horse");
  assert.strictEqual(await comparePassword("correct horse", hash), true);
  assert.strictEqual(await comparePassword("wrong", hash), false);
});

test("walletCrypto: encrypt/decrypt roundtrip is lossless", () => {
  const pk = "0xdeadbeefcafebabe1234567890abcdef";
  const stored = encryptKey(pk);
  assert.strictEqual(isEncrypted(stored), true);
  assert.strictEqual(decryptKey(stored), pk);
  // Ciphertext must not contain the plaintext
  assert.ok(!stored.includes("deadbeef"));
});

test("walletCrypto: legacy plaintext key still readable (migration path)", () => {
  const legacy = "0x1111222233334444";
  assert.strictEqual(isEncrypted(legacy), false);
  assert.strictEqual(decryptKey(legacy), legacy);
});

test("walletCrypto: tampered ciphertext fails closed", () => {
  const stored = encryptKey("secret-key-material");
  const [iv, tag, ct] = stored.split(":");
  const flipped = (parseInt(ct[0], 16) ^ 0xff).toString(16) + ct.slice(1);
  // Tampered data is no longer a valid decryption — decryptKey must not
  // return the original
  assert.notStrictEqual(decryptKey(`${iv}:${tag}:${flipped}`), "secret-key-material");
});
