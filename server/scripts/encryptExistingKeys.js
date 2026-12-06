/**
 * encryptExistingKeys.js
 * One-time migration: encrypts all plaintext private keys already in MongoDB.
 *
 * Usage:
 *   cd server
 *   WALLET_ENCRYPTION_KEY=<64-char-hex> node scripts/encryptExistingKeys.js
 *
 * The script is IDEMPOTENT — it skips rows that are already encrypted.
 * It does NOT delete or transform any other fields.
 */

require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });

const mongoose  = require("mongoose");
const Erc20Wallet = require("../models/Erc20Wallet");
const BtcWallet   = require("../models/BtcWallet");
const BNBWallet   = require("../models/BNBWallet");
const { encryptKey, isEncrypted } = require("../utils/walletCrypto");

async function migrateCollection(Model, label) {
  const docs   = await Model.find({});
  let skipped  = 0;
  let migrated = 0;
  let failed   = 0;

  for (const doc of docs) {
    if (!doc.privateKey) { skipped++; continue; }
    if (isEncrypted(doc.privateKey)) { skipped++; continue; }

    try {
      const encrypted = encryptKey(doc.privateKey);
      await Model.updateOne({ _id: doc._id }, { $set: { privateKey: encrypted } });
      migrated++;
    } catch (err) {
      console.error(`  ✗ Failed to encrypt ${label} doc ${doc._id}: ${err.message}`);
      failed++;
    }
  }

  console.log(`  ${label}: ${migrated} migrated, ${skipped} skipped (already encrypted or empty), ${failed} failed`);
  return failed === 0;
}

async function run() {
  if (!process.env.WALLET_ENCRYPTION_KEY) {
    console.error("ERROR: WALLET_ENCRYPTION_KEY env var is not set.");
    process.exit(1);
  }
  if (!process.env.MONGO_URL) {
    console.error("ERROR: MONGO_URL env var is not set.");
    process.exit(1);
  }

  console.log("Connecting to MongoDB...");
  await mongoose.connect(process.env.MONGO_URL);
  console.log("Connected. Starting migration...\n");

  const ok1 = await migrateCollection(Erc20Wallet, "Erc20Wallet (ETH/ERC-20)");
  const ok2 = await migrateCollection(BtcWallet,   "BtcWallet   (BTC)");
  const ok3 = await migrateCollection(BNBWallet,   "BNBWallet   (BNB)");

  console.log("\nMigration complete.");
  if (!ok1 || !ok2 || !ok3) {
    console.warn("Some records failed — review errors above before proceeding.");
    process.exit(1);
  }

  await mongoose.disconnect();
  process.exit(0);
}

run().catch((err) => {
  console.error("Unhandled error:", err);
  process.exit(1);
});
