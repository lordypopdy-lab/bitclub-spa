/**
 * setAdmin.js — grant or revoke the admin role for a user.
 *
 * Usage:
 *   node scripts/setAdmin.js <email>            # promote to admin
 *   node scripts/setAdmin.js <email> --revoke   # demote to user
 *
 * Alternative (no DB write): add the email to the ADMIN_EMAILS env var
 * (comma-separated) — requireAdmin honours it as a bootstrap path.
 */
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/user");

(async () => {
  const [email, flag] = process.argv.slice(2);

  if (!email) {
    console.error("Usage: node scripts/setAdmin.js <email> [--revoke]");
    process.exit(1);
  }

  const revoke = flag === "--revoke";

  try {
    await mongoose.connect(process.env.MONGO_URL);

    const result = await User.updateOne(
      { email: email.toLowerCase().trim() },
      { $set: { role: revoke ? "user" : "admin" } }
    );

    if (result.matchedCount === 0) {
      console.error("No user found with that email.");
      process.exit(1);
    }

    console.log(`${email} is now ${revoke ? "a regular user" : "an admin"}.`);
    process.exit(0);
  } catch (err) {
    console.error("Failed:", err.message);
    process.exit(1);
  }
})();
