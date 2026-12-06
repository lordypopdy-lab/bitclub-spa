const axios    = require("axios");
const jwt      = require("jsonwebtoken");
const { ethers }  = require("ethers");
const CoinKey     = require("coinkey");

const User             = require("../models/user");
const KycModel         = require("../models/OtpModel");
const Admin            = require("../models/AdminModel/admin");
const history          = require("../models/history");
const PauseLogs        = require("../models/trxHistory");
const ContractTwo      = require("../models/contractTwo");
const Erc20Wallet      = require("../models/Erc20Wallet");
const BtcWallet        = require("../models/BtcWallet");
const BNBWallet        = require("../models/BNBWallet");
const UserSecurity     = require("../models/checkPin");
const UserContractOne  = require("../models/contractOne");
const NotificationModel = require("../models/notification");
const userInfomation    = require("../models/userInformation");

const { hashPassword, comparePassword } = require("../helpers/auth");
const { encryptKey } = require("../utils/walletCrypto");
const { verifyGoogleIdToken } = require("../utils/googleVerify");

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Sign the session JWT for a user. */
function signSessionToken(user) {
  return jwt.sign(
    { id: user._id, email: user.email, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

/** Attach the httpOnly session cookie and return the safe user payload. */
function sendSession(res, user) {
  const token = signSessionToken(user);
  res
    .cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    })
    .json({
      _id: user._id,
      name: user.name,
      email: user.email,
      picture: user.picture,
      verification: user.verification,
      NotificationSeen: user.NotificationSeen,
    });
}

/**
 * Validates and coerces a client-supplied financial number.
 * Returns { ok, value } — never trusts NaN / Infinity / huge values.
 */
function toFiniteNumber(v, { min = 0, max = 1e15 } = {}) {
  const n = Number(v);
  if (v === undefined || v === null || v === "" || !Number.isFinite(n)) {
    return { ok: false };
  }
  if (n < min || n > max) return { ok: false };
  return { ok: true, value: n };
}

/** Clamps a free-form string field (hashes, names) to a sane length. */
function cleanStr(v, maxLen = 256) {
  if (typeof v !== "string") return "";
  return v.slice(0, maxLen);
}

// ─────────────────────────────────────────────────────────────────────────────
// KYC Management  (admin-only — protected by requireAdmin in routes)
// ─────────────────────────────────────────────────────────────────────────────

const DeclineKyc = async (req, res) => {
  try {
    const { kycDecline } = req.body;
    if (!kycDecline) return res.status(400).json({ error: "KYC ID required." });

    const result = await KycModel.updateOne(
      { _id: kycDecline },
      { $set: { kycStatus: "Declined", reviewedBy: req.user.email } }
    );
    if (result.modifiedCount > 0) {
      // Keep the user record in sync so the UI reflects the decision
      const record = await KycModel.findOne({ _id: kycDecline }, { email: 1 });
      if (record) {
        await User.updateOne(
          { email: record.email },
          { $set: { verification: "Declined" } }
        );
      }
      return res.json({ success: "KYC declined successfully." });
    }
    return res.status(404).json({ error: "KYC record not found." });
  } catch (err) {
    console.error("DeclineKyc error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const DeleteKyc = async (req, res) => {
  try {
    const { kycAction } = req.body;
    if (!kycAction) return res.status(400).json({ error: "KYC ID required." });

    const record = await KycModel.findOne({ _id: kycAction }, { email: 1 });
    const result = await KycModel.deleteOne({ _id: kycAction });
    if (result.deletedCount > 0) {
      if (record) {
        await User.updateOne(
          { email: record.email },
          { $set: { verification: "Unverified" } }
        );
      }
      return res.json({ success: "KYC request deleted." });
    }
    return res.status(404).json({ error: "KYC record not found." });
  } catch (err) {
    console.error("DeleteKyc error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const ApproveKyc = async (req, res) => {
  try {
    const { kycApprove } = req.body;
    if (!kycApprove) return res.status(400).json({ error: "KYC ID required." });

    const result = await KycModel.updateOne(
      { _id: kycApprove },
      { $set: { kycStatus: "Approved", reviewedBy: req.user.email } }
    );
    if (result.modifiedCount > 0) {
      const record = await KycModel.findOne({ _id: kycApprove }, { email: 1 });
      if (record) {
        await User.updateOne(
          { email: record.email },
          { $set: { verification: "Verified" } }
        );
      }
      return res.json({ success: "KYC approved successfully." });
    }
    return res.status(404).json({ error: "KYC record not found." });
  } catch (err) {
    console.error("ApproveKyc error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

/**
 * Admin-only list of KYC submissions.
 * The identity image (kycPic) is NEVER included here — admins must
 * request a specific record via getKycImage.
 */
const fetchAllKyc = async (req, res) => {
  try {
    const kyc = await KycModel.find(
      {},
      { kycPic: 0 }
    ).lean();
    return res.json({ kyc });
  } catch (err) {
    console.error("fetchAllKyc error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

/**
 * Admin-only: fetch a single KYC record including the identity image,
 * so a reviewer can inspect the document. Logged only by id.
 */
const getKycImage = async (req, res) => {
  try {
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: "KYC ID required." });

    const record = await KycModel.findOne({ _id: id }, { kycPic: 1, email: 1, kycStatus: 1 });
    if (!record) return res.status(404).json({ error: "KYC record not found." });

    return res.json({
      id: record._id,
      email: record.email,
      kycStatus: record.kycStatus,
      kycPic: record.kycPic,
    });
  } catch (err) {
    // Do not echo record contents into logs
    console.error("getKycImage error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const fetchKyc = async (req, res) => {
  try {
    // req.user.email is set by requireAuth + requireSelf — safe to use directly
    const email = req.user.email;
    const record = await KycModel.findOne({ email });

    if (record?.kycStatus === "Verified")  return res.json({ status: "Verified" });
    if (record?.kycStatus === "Approved")  return res.json({ status: "Approved" });
    if (record?.kycStatus === "Inreview")  return res.json({ status: "Inreview" });
    if (record?.kycStatus === "Declined")  return res.json({ status: "Declined" });
    return res.json({ status: "Unverified" });
  } catch (err) {
    console.error("fetchKyc error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Registration & Login
// ─────────────────────────────────────────────────────────────────────────────

const registerUser = async (req, res) => {
  try {
    const { name, email, password, comfirmPassword } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Name is required." });
    }
    if (!email || !EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ error: "A valid email is required." });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters." });
    }
    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      return res.status(400).json({ error: "Password must contain letters and numbers." });
    }
    if (password !== comfirmPassword) {
      return res.status(400).json({ error: "Passwords do not match." });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const hashedPassword = await hashPassword(password);
    const user = await User.create({
      picture: "",
      citizenId: "",
      verification: "Unverified",
      name: name.trim().slice(0, 120),
      email: normalizedEmail,
      password: hashedPassword,
      NotificationSeen: 0,
      role: "user",
    });

    // Best-effort admin counter update — don't block registration on failure
    Admin.updateOne(
      { adminEmail: "bitclubcontract@gmail.com" },
      { $inc: { totalUser: 1 } }
    ).catch((e) => console.error("Admin counter update failed:", e.message));

    // Return minimal user info — no password, no internal fields.
    // Login is required right after registering (no auto-session).
    return res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      verification: user.verification,
    });
  } catch (err) {
    console.error("registerUser error:", err.message);
    return res.status(500).json({ error: "Registration failed. Please try again." });
  }
};

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      // Generic message — don't reveal whether email exists
      return res.status(401).json({ error: "Invalid email or password." });
    }

    if (!user.password) {
      // Google-only account — no password set
      return res.status(401).json({ error: "This account uses Google sign-in. Please log in with Google." });
    }

    const match = await comparePassword(password, user.password);
    if (!match) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    sendSession(res, user);
  } catch (err) {
    console.error("loginUser error:", err.message);
    return res.status(500).json({ error: "Login failed. Please try again." });
  }
};

/**
 * Google sign-in.
 * SECURITY: the ONLY trusted input is `credential` — the raw Google ID token.
 * Email, name and picture are extracted from the verified token server-side.
 * The frontend must never send email/name directly.
 */
const googleLogin = async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ error: "Google credential is required." });
    }

    const verified = await verifyGoogleIdToken(credential);
    if (!verified) {
      return res.status(401).json({ error: "Google sign-in could not be verified." });
    }

    const { email, name, picture } = verified;

    let user = await User.findOne({ email });

    if (user) {
      // Refresh profile info from the verified Google payload
      await User.updateOne(
        { email },
        { $set: { name: name.slice(0, 120), picture: picture || user.picture } }
      );
      user.name    = name.slice(0, 120);
      user.picture = picture || user.picture;
    } else {
      user = await User.create({
        picture: picture || "",
        citizenId: "",
        verification: "Unverified",
        name: name.slice(0, 120),
        email,
        NotificationSeen: 0,
        role: "user",
      });

      Admin.updateOne(
        { adminEmail: "bitclubcontract@gmail.com" },
        { $inc: { totalUser: 1 } }
      ).catch((e) => console.error("Admin counter update failed:", e.message));
    }

    sendSession(res, user);
  } catch (err) {
    console.error("googleLogin error:", err.message);
    return res.status(500).json({ error: "Google sign-in failed." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Profile & User info
// ─────────────────────────────────────────────────────────────────────────────

const getProfile = async (req, res) => {
  try {
    // requireAuth + requireSelf already verified identity
    const user = await User.findOne(
      { email: req.user.email },
      { password: 0 }  // never return the password hash
    );
    if (!user) return res.status(404).json({ error: "User not found." });
    return res.json(user);
  } catch (err) {
    console.error("getProfile error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const userInfo = async (req, res) => {
  try {
    const email   = req.user.email;
    const { Id, Country } = req.body;

    if (Id !== undefined && typeof Id !== "string") {
      return res.status(400).json({ error: "Invalid Id value." });
    }
    if (Country !== undefined && typeof Country !== "string") {
      return res.status(400).json({ error: "Invalid Country value." });
    }

    const existing = await userInfomation.findOne({ email });
    if (existing) {
      await userInfomation.updateOne(
        { email },
        { $set: { Id: Id || existing.Id, Country: Country || existing.Country } }
      );
      return res.json({ message: "Updated" });
    }

    await userInfomation.create({ email, Id, Country });
    return res.json({ message: "success" });
  } catch (err) {
    console.error("userInfo error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const updateUserName = async (req, res) => {
  try {
    const email = req.user.email;
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Name is required." });
    }

    const result = await User.updateOne(
      { email },
      { $set: { name: name.trim().slice(0, 120) } }
    );

    if (result.modifiedCount > 0) {
      return res.json({ message: "Name updated successfully." });
    }
    return res.status(404).json({ error: "User not found." });
  } catch (err) {
    console.error("updateUserName error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const changePassword = async (req, res) => {
  try {
    const email = req.user.email;
    const { current, newPassword, comfirmNewPassword } = req.body;

    if (!current)            return res.status(400).json({ error: "Current password is required." });
    if (!newPassword)        return res.status(400).json({ error: "New password is required." });
    if (newPassword.length < 8) return res.status(400).json({ error: "New password must be at least 8 characters." });
    if (newPassword !== comfirmNewPassword) {
      return res.status(400).json({ error: "New passwords do not match." });
    }

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ error: "User not found." });

    if (!user.password) {
      return res.status(400).json({ error: "This account uses Google sign-in and has no password." });
    }

    const match = await comparePassword(current, user.password);
    if (!match) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }

    const hashedNew = await hashPassword(newPassword);
    await User.updateOne({ email }, { $set: { password: hashedNew } });

    return res.json({ success: "Password updated successfully." });
  } catch (err) {
    console.error("changePassword error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PIN
// ─────────────────────────────────────────────────────────────────────────────

const pinCheck = async (req, res) => {
  try {
    const email = req.user.email;
    const exists = await UserSecurity.findOne({ email });
    return res.json({ exists: !!exists });
  } catch (err) {
    console.error("pinCheck error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const createPin = async (req, res) => {
  try {
    const email = req.user.email;
    const { pin1, pin2, pin3, pin4 } = req.body;

    if (!pin1 || !pin2 || !pin3 || !pin4) {
      return res.status(400).json({ error: "All 4 PIN digits are required." });
    }
    // Only single digits accepted
    if (![pin1, pin2, pin3, pin4].every((d) => /^[0-9]$/.test(String(d)))) {
      return res.status(400).json({ error: "PIN digits must be numeric." });
    }

    // Reject if PIN already set — user must change via SecurityCenter
    const existing = await UserSecurity.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: "PIN already set. Use Security Center to change it." });
    }

    const PIN    = `${pin1}${pin2}${pin3}${pin4}`;
    const hashed = await hashPassword(PIN);
    await UserSecurity.create({ email, pin: hashed });

    return res.json({ success: "PIN created successfully." });
  } catch (err) {
    console.error("createPin error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const pinVerify = async (req, res) => {
  try {
    const email = req.user.email;
    const { pin1, pin2, pin3, pin4 } = req.body;

    if (!pin1 || !pin2 || !pin3 || !pin4) {
      return res.status(400).json({ error: "All 4 PIN digits are required." });
    }

    const userPin = await UserSecurity.findOne({ email });
    if (!userPin) {
      return res.status(404).json({ error: "No PIN found. Please create one first." });
    }

    const PIN   = `${pin1}${pin2}${pin3}${pin4}`;
    const match = await comparePassword(PIN, userPin.pin);

    if (match) return res.json({ success: "PIN verified." });
    return res.status(401).json({ error: "Incorrect PIN." });
  } catch (err) {
    console.error("pinVerify error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// KYC Submission  (image stored ONLY in the KYC collection — no copies
// on the user record or the info collection)
// ─────────────────────────────────────────────────────────────────────────────

const citizenId = async (req, res) => {
  try {
    const email  = req.user.email;
    const { imgSrc } = req.body;

    if (!imgSrc) return res.status(400).json({ error: "ID image is required." });

    // Accept only a data URL image, capped by the express json body limit
    if (typeof imgSrc !== "string" || !/^data:image\//.test(imgSrc)) {
      return res.status(400).json({ error: "Invalid ID image format." });
    }

    await KycModel.updateOne(
      { email },
      { $set: { kycStatus: "Inreview", kycPic: imgSrc, submittedAt: new Date() } },
      { upsert: true }
    );

    await User.updateOne(
      { email },
      { $set: { verification: "Inreview" } }
    );

    return res.json({ success: "KYC submitted successfully." });
  } catch (err) {
    console.error("citizenId error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// History & Notifications
// ─────────────────────────────────────────────────────────────────────────────

const getHistory = async (req, res) => {
  try {
    const email = req.user.email;
    const historyList = await history.find({ email }).sort({ timestamp: -1 });
    return res.json({ historyList });
  } catch (err) {
    console.error("getHistory error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const getNotification = async (req, res) => {
  try {
    const email = req.user.email;
    const notificationList = await NotificationModel
      .find({ email })
      .sort({ timestamp: -1 });
    return res.json({ notificationList });
  } catch (err) {
    console.error("getNotification error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

/**
 * Mark all notifications as read and reset the unread counter to 0.
 */
const markNotificationsRead = async (req, res) => {
  try {
    const email = req.user.email;
    await User.updateOne({ email }, { $set: { NotificationSeen: 0 } });
    return res.json({ success: "Notifications marked as read." });
  } catch (err) {
    console.error("markNotificationsRead error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const createNotification = async (req, res) => {
  try {
    const email = req.user.email;
    const { For, valueSend, amount } = req.body;

    if (!For) return res.status(400).json({ error: "Notification type is required." });

    const NotificationList = {
      ForcontractActivation:    { header: "Contract Activated! 🎉",          message: "Your contract has been successfully ✅ activated. We are excited 😍 to support you and ensure a seamless experience. Enjoy the benefits of your new contract!" },
      ForContractProfitWithdraw:{ header: "Profit Withdrawn! 👍",             message: "Profit withdrawn successfully. Transaction completed ✅" },
      IDverification:           { header: "Submitted Successfully! ✅",       message: "Thank you for submitting your ID for verification. We have received your documents and they are currently under review. You will be notified once complete." },
      ForcontractOneReActivation:{ header: "Contract Reactivated! 🎉",        message: "Your contract has been successfully ✅ reactivated. We are thrilled 😇 to have you back! Enjoy the continued benefits and services." },
      ForContractPauseAndWithdraw:{ header: "Contract Paused and Withdrawn! 🎉", message: "Your contract has been successfully ✅ paused and withdrawn." },
      sendSuccess:              { header: "Transfer Successful! 👍",           message: "Your transfer has been sent successfully. Transaction completed ✅" },
    };

    const tpl = NotificationList[For];
    if (!tpl) return res.status(400).json({ error: "Unknown notification type." });

    const timestamp = Date.now();

    await NotificationModel.create({
      email,
      For,
      message: tpl.message,
      header:  tpl.header,
      timestamp,
    });

    await User.updateOne({ email }, { $inc: { NotificationSeen: 1 } });

    // For send transactions, also create a history record — amounts are
    // validated server-side, never taken at face value beyond numeric checks.
    if (For === "sendSuccess" && valueSend !== undefined && amount !== undefined) {
      const valueEth = toFiniteNumber(valueSend, { min: 0, max: 1e9 });
      const valueUsd = toFiniteNumber(amount,   { min: 0, max: 1e12 });
      if (!valueEth.ok || !valueUsd.ok) {
        return res.status(400).json({ error: "Invalid transaction amounts." });
      }
      await history.create({
        email,
        type:      "Sent",
        Status:    "Success",
        valueEth:  valueEth.value,
        valueUsd:  valueUsd.value,
        timestamp,
      });
    }

    return res.json({ success: "Notification created." });
  } catch (err) {
    console.error("createNotification error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Token list (public)
// ─────────────────────────────────────────────────────────────────────────────

const tokenViews = async (req, res) => {
  try {
    const response = await fetch(
      "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd",
      { signal: AbortSignal.timeout(8000) }
    );
    if (!response.ok) {
      return res.status(502).json({ error: "Failed to fetch market data." });
    }
    const data = await response.json();
    return res.json({ tokens: data });
  } catch (err) {
    console.error("tokenViews error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Wallets  (create or return existing — private keys encrypted at rest)
// ─────────────────────────────────────────────────────────────────────────────

const Erc20WalletAuth = async (req, res) => {
  try {
    const email = req.user.email;
    const existing = await Erc20Wallet.findOne({ email });

    if (existing) {
      return res.json({ address: existing.walletAddress });
    }

    const wallet = ethers.Wallet.createRandom();
    await Erc20Wallet.create({
      email,
      privateKey:    encryptKey(wallet.privateKey),
      walletAddress: wallet.address,
    });

    return res.json({ address: wallet.address });
  } catch (err) {
    console.error("Erc20WalletAuth error:", err.message);
    return res.status(500).json({ error: "Failed to create ETH wallet." });
  }
};

const BtcWalletAuth = async (req, res) => {
  try {
    const email = req.user.email;
    const existing = await BtcWallet.findOne({ email });

    if (existing) {
      return res.json({ address: existing.walletAddress });
    }

    const wallet = CoinKey.createRandom();
    await BtcWallet.create({
      email,
      privateKey:    encryptKey(wallet.privateKey.toString("hex")),
      walletAddress: wallet.publicAddress,
    });

    return res.json({ address: wallet.publicAddress });
  } catch (err) {
    console.error("BtcWalletAuth error:", err.message);
    return res.status(500).json({ error: "Failed to create BTC wallet." });
  }
};

const BNBWalletAuth = async (req, res) => {
  try {
    const email = req.user.email;
    const existing = await BNBWallet.findOne({ email });

    if (existing) {
      return res.json({ address: existing.walletAddress });
    }

    const wallet = ethers.Wallet.createRandom();
    await BNBWallet.create({
      email,
      privateKey:    encryptKey(wallet.privateKey),
      walletAddress: wallet.address,
    });

    return res.json({ address: wallet.address });
  } catch (err) {
    console.error("BNBWalletAuth error:", err.message);
    return res.status(500).json({ error: "Failed to create BNB wallet." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Account balances
// ─────────────────────────────────────────────────────────────────────────────

const getAccounts = async (req, res) => {
  try {
    const email = req.user.email;

    const [erc20, btc, bnb] = await Promise.all([
      Erc20Wallet.findOne({ email }),
      BtcWallet.findOne({ email }),
      BNBWallet.findOne({ email }),
    ]);

    const accounts = [];

    if (erc20?.walletAddress) {
      let balance = 0;
      try {
        const r = await axios.get("https://api.etherscan.io/api", {
          params: {
            module: "account", action: "balance",
            address: erc20.walletAddress, tag: "latest",
            apikey: process.env.ETHERSCAN_API_KEY,
          },
          timeout: 5000,
        });
        balance = Number(r.data.result) / 1e18;
      } catch (e) { console.error("ETH balance fetch:", e.message); }
      accounts.push({ type: "ERC20", address: erc20.walletAddress, balance, currency: "ETH" });
    }

    if (btc?.walletAddress) {
      let balance = 0;
      try {
        const r = await axios.get(
          `https://blockchain.info/q/addressbalance/${btc.walletAddress}`,
          { timeout: 5000 }
        );
        balance = Number(r.data) / 1e8;
      } catch (e) { console.error("BTC balance fetch:", e.message); }
      accounts.push({ type: "BTC", address: btc.walletAddress, balance, currency: "BTC" });
    }

    if (bnb?.walletAddress) {
      let balance = 0;
      try {
        const r = await axios.get("https://api.bscscan.com/api", {
          params: {
            module: "account", action: "balance",
            address: bnb.walletAddress, tag: "latest",
            apikey: process.env.BSCSCAN_API_KEY,
          },
          timeout: 5000,
        });
        balance = Number(r.data.result) / 1e18;
      } catch (e) { console.error("BNB balance fetch:", e.message); }
      accounts.push({ type: "BNB", address: bnb.walletAddress, balance, currency: "BNB" });
    }

    return res.json({ success: true, accounts });
  } catch (err) {
    console.error("getAccounts error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Contract One
//
// SECURITY: all client-submitted numeric fields (prices, gas, profit) are
// validated and coerced server-side. On-chain values (transactionHash,
// blockNumber, ...) are stored as reference data only — they are never used
// to compute balances or profit without numeric validation. Full on-chain
// verification of the deposit tx is scheduled for Phase 2.
// ─────────────────────────────────────────────────────────────────────────────

/** Shared validator for the client-submitted contract payload. */
function validateContractPayload(body) {
  const contractPrice = toFiniteNumber(body.contractPrice, { min: 0, max: 1e9 });
  if (!contractPrice.ok) {
    return { error: "Invalid contract price." };
  }
  const priceUsd = toFiniteNumber(body.priceUsd, { min: 0, max: 1e12 });
  const gasFee   = toFiniteNumber(body.gasFee, { min: 0, max: 1e6 });

  return {
    contractPrice: contractPrice.value,
    priceUsd:      priceUsd.ok ? priceUsd.value : contractPrice.value,
    gasFee:        gasFee.ok ? gasFee.value : 0,
    to:            cleanStr(body.to, 64),
    from:          cleanStr(body.from, 64),
    name:          cleanStr(body.name, 120),
    status:        cleanStr(body.status, 32),
    transactionHash: cleanStr(body.transactionHash, 128),
    blockHash:       cleanStr(body.blockHash, 128),
    blockNumber:     toFiniteNumber(body.blockNumber, { min: 0, max: 1e12 }).value || 0,
    cumulativeGasUsed: toFiniteNumber(body.cumulativeGasUsed, { min: 0, max: 1e12 }).value || 0,
  };
}

/** Recomputes the profit share from validated inputs (never trusts the client value). */
async function distributeProfitShare(ContractModel, contractPrice, admin, isContractTwo) {
  const activeCount = await ContractModel.countDocuments({ status: "Activated" });
  const profitShare = (contractPrice * admin.IncreasePercent) / Math.max(1, activeCount);

  await ContractModel.updateMany({ status: "Activated" }, { $inc: { contractProfit: profitShare } });
  const adminInc = { totalContractProfit: profitShare };
  if (isContractTwo) adminInc.totalContractTwo = 1;
  else adminInc.totalContractOne = 1;
  await Admin.updateOne(
    { adminEmail: "bitclubcontract@gmail.com" },
    { $inc: adminInc }
  );
}

const contractOne = async (req, res) => {
  try {
    const email = req.user.email;

    const existing = await UserContractOne.findOne({ email });
    if (existing) {
      return res.json({ activated: true, success: "Contract already activated." });
    }

    const v = validateContractPayload(req.body);
    if (v.error) return res.status(400).json({ error: v.error });

    // Duplicate-submission guard: same tx hash cannot activate twice
    if (v.transactionHash) {
      const dup = await UserContractOne.findOne({ transactionHash: v.transactionHash });
      if (dup) return res.status(409).json({ error: "This transaction has already been used." });
    }

    function setExpirationDate() {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      return d;
    }

    const created = await UserContractOne.create({
      ...v,
      email,
      contractProfit: 0,
      tmp: new Date(), minWithrawalDate: setExpirationDate(),
    });

    await history.create({
      email, type: "Deposite", Status: "Success",
      valueEth: v.contractPrice, valueUsd: v.priceUsd,
      timestamp: Date.now(),
    });

    const admin = await Admin.findOne({ adminEmail: "bitclubcontract@gmail.com" });
    if (admin) {
      await distributeProfitShare(UserContractOne, v.contractPrice, admin, false);
    } else {
      await Admin.create({
        totalUser: 1, totalContractOne: 1, totalContractTwo: 0,
        adminName: "Bitclub", adminEmail: "bitclubcontract@gmail.com",
        totalContractProfit: 0, contractOnePrice: v.contractPrice,
        contractTwoPrice: 0, marketCap: 0, IncreasePercent: 0.15,
      });
    }

    return res.json({ success: "Contract created successfully.", data: { contract: created } });
  } catch (err) {
    console.error("contractOne error:", err.message);
    return res.status(500).json({ error: "Error creating contract." });
  }
};

const getContractOne = async (req, res) => {
  try {
    const email = req.user.email;
    const contract = await UserContractOne.findOne({ email });
    if (contract) return res.json({ success: "Data fetched successfully.", contractOne: contract });
    return res.json({ message: false });
  } catch (err) {
    console.error("getContractOne error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const contractOneCheck = async (req, res) => {
  try {
    const email = req.user.email;
    const exists = await UserContractOne.findOne({ email });
    return res.json({ status: !!exists });
  } catch (err) {
    return res.status(500).json({ error: "Server error." });
  }
};

const pauseContractOne = async (req, res) => {
  try {
    const email = req.user.email;
    await UserContractOne.updateOne(
      { email },
      { $set: { status: "Paused", contractPrice: 0, contractProfit: 0 } }
    );
    return res.json({ success: "Contract paused successfully." });
  } catch (err) {
    console.error("pauseContractOne error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const reActivateContractOne = async (req, res) => {
  try {
    const email = req.user.email;

    const v = validateContractPayload(req.body);
    if (v.error) return res.status(400).json({ error: v.error });

    // Duplicate-submission guard for reactivation
    if (v.transactionHash) {
      const dup = await UserContractOne.findOne({ transactionHash: v.transactionHash });
      if (dup && dup.email !== email) {
        return res.status(409).json({ error: "This transaction has already been used." });
      }
    }

    function setExpirationDate() {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      return d;
    }

    await UserContractOne.updateOne(
      { email },
      {
        $set: {
          ...v,
          contractProfit: 0,
          tmp: new Date(), minWithrawalDate: setExpirationDate(),
        },
      }
    );

    await history.create({
      email, type: "Deposite", Status: "Success",
      valueEth: v.contractPrice, valueUsd: v.priceUsd,
      timestamp: Date.now(),
    });

    const admin = await Admin.findOne({ adminEmail: "bitclubcontract@gmail.com" });
    if (admin) {
      await distributeProfitShare(UserContractOne, v.contractPrice, admin, false);
    }

    return res.json({ success: "Contract reactivated successfully." });
  } catch (err) {
    console.error("reActivateContractOne error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const contractOneTrxLogs = async (req, res) => {
  try {
    const email = req.user.email;
    const amount = toFiniteNumber(req.body.amount, { min: 0.00000001, max: 1e9 });
    const priceEth = toFiniteNumber(req.body.priceEth, { min: 0, max: 1e9 });
    if (!amount.ok || !priceEth.ok) {
      return res.status(400).json({ error: "Valid transaction amounts are required." });
    }

    await PauseLogs.create({
      name: cleanStr(req.body.name, 120),
      email,
      amount: amount.value,
      to:   cleanStr(req.body.to, 64),
      from: cleanStr(req.body.from, 64),
      blockNumber:    toFiniteNumber(req.body.blockNumber, { min: 0, max: 1e12 }).value || 0,
      transactionHash: cleanStr(req.body.transactionHash, 128),
      status:    cleanStr(req.body.status, 32),
      blockHash: cleanStr(req.body.blockHash, 128),
      gasFee:    toFiniteNumber(req.body.gasFee, { min: 0, max: 1e6 }).value || 0,
      contractProfit: toFiniteNumber(req.body.contractProfit, { min: 0, max: 1e9 }).value || 0,
      contractPrice:  toFiniteNumber(req.body.contractPrice, { min: 0, max: 1e9 }).value || 0,
    });

    await history.create({
      email, type: "Withdrawn", Status: "Success",
      valueEth: priceEth.value, valueUsd: amount.value,
      timestamp: Date.now(),
    });

    return res.json({ success: "Transaction logged." });
  } catch (err) {
    console.error("contractOneTrxLogs error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

/**
 * Withdraw contract-one profit.
 * Atomic decrement: the update only succeeds when the contract still holds
 * at least `amount`, which makes concurrent duplicate withdrawals impossible.
 */
const getProfitOne = async (req, res) => {
  try {
    const email = req.user.email;
    const amount = toFiniteNumber(req.body.amount, { min: 0.00000001, max: 1e9 });
    if (!amount.ok) {
      return res.status(400).json({ error: "Valid withdrawal amount is required." });
    }

    const result = await UserContractOne.updateOne(
      { email, contractProfit: { $gte: amount.value } },
      { $inc: { contractProfit: -amount.value } }
    );

    if (result.matchedCount === 0) {
      return res.status(400).json({ error: "Withdrawal amount exceeds available profit." });
    }

    return res.json({ success: true });
  } catch (err) {
    console.error("getProfitOne error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Contract Two (same security model as Contract One)
// ─────────────────────────────────────────────────────────────────────────────

const contractTwo = async (req, res) => {
  try {
    const email = req.user.email;

    const existing = await ContractTwo.findOne({ email });
    if (existing) {
      return res.json({ activated: true, success: "Contract already activated." });
    }

    const v = validateContractPayload(req.body);
    if (v.error) return res.status(400).json({ error: v.error });

    if (v.transactionHash) {
      const dup = await ContractTwo.findOne({ transactionHash: v.transactionHash });
      if (dup) return res.status(409).json({ error: "This transaction has already been used." });
    }

    function setExpirationDate() {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      return d;
    }

    const created = await ContractTwo.create({
      ...v,
      email,
      contractProfit: 0,
      tmp: new Date(), minWithrawalDate: setExpirationDate(),
    });

    await history.create({
      email, type: "Deposite", Status: "Success",
      valueEth: v.contractPrice, valueUsd: v.priceUsd,
      timestamp: Date.now(),
    });

    const admin = await Admin.findOne({ adminEmail: "bitclubcontract@gmail.com" });
    if (admin) {
      await distributeProfitShare(ContractTwo, v.contractPrice, admin, true);
    } else {
      await Admin.create({
        totalUser: 1, totalContractOne: 0, totalContractTwo: 1,
        adminName: "Bitclub", adminEmail: "bitclubcontract@gmail.com",
        totalContractProfit: 0, contractOnePrice: 0,
        contractTwoPrice: v.contractPrice, marketCap: 0, IncreasePercent: 0.15,
      });
    }

    return res.json({ success: "Contract created successfully.", data: { contract: created } });
  } catch (err) {
    console.error("contractTwo error:", err.message);
    return res.status(500).json({ error: "Error creating contract." });
  }
};

const getContractTwo = async (req, res) => {
  try {
    const email = req.user.email;
    const contract = await ContractTwo.findOne({ email });
    if (contract) return res.json({ success: "Data fetched successfully.", contractOne: contract });
    return res.json({ message: false });
  } catch (err) {
    console.error("getContractTwo error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const contractTwoCheck = async (req, res) => {
  try {
    const email = req.user.email;
    const exists = await ContractTwo.findOne({ email });
    return res.json({ status: !!exists });
  } catch (err) {
    return res.status(500).json({ error: "Server error." });
  }
};

const pauseContractTwo = async (req, res) => {
  try {
    const email = req.user.email;
    await ContractTwo.updateOne(
      { email },
      { $set: { status: "Paused", contractPrice: 0, contractProfit: 0 } }
    );
    return res.json({ success: "Contract paused successfully." });
  } catch (err) {
    console.error("pauseContractTwo error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const reActivateContractTwo = async (req, res) => {
  try {
    const email = req.user.email;

    const v = validateContractPayload(req.body);
    if (v.error) return res.status(400).json({ error: v.error });

    if (v.transactionHash) {
      const dup = await ContractTwo.findOne({ transactionHash: v.transactionHash });
      if (dup && dup.email !== email) {
        return res.status(409).json({ error: "This transaction has already been used." });
      }
    }

    function setExpirationDate() {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      return d;
    }

    await ContractTwo.updateOne(
      { email },
      {
        $set: {
          ...v,
          contractProfit: 0,
          tmp: new Date(), minWithrawalDate: setExpirationDate(),
        },
      }
    );

    await history.create({
      email, type: "Deposite", Status: "Success",
      valueEth: v.contractPrice, valueUsd: v.priceUsd,
      timestamp: Date.now(),
    });

    const admin = await Admin.findOne({ adminEmail: "bitclubcontract@gmail.com" });
    if (admin) {
      await distributeProfitShare(ContractTwo, v.contractPrice, admin, true);
    }

    return res.json({ success: "Contract reactivated successfully." });
  } catch (err) {
    console.error("reActivateContractTwo error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const contractTwoTrxLogs = async (req, res) => {
  try {
    const email = req.user.email;
    const amount = toFiniteNumber(req.body.amount, { min: 0.00000001, max: 1e9 });
    const priceEth = toFiniteNumber(req.body.priceEth, { min: 0, max: 1e9 });
    if (!amount.ok || !priceEth.ok) {
      return res.status(400).json({ error: "Valid transaction amounts are required." });
    }

    await PauseLogs.create({
      name: cleanStr(req.body.name, 120),
      email,
      amount: amount.value,
      to:   cleanStr(req.body.to, 64),
      from: cleanStr(req.body.from, 64),
      blockNumber:    toFiniteNumber(req.body.blockNumber, { min: 0, max: 1e12 }).value || 0,
      transactionHash: cleanStr(req.body.transactionHash, 128),
      status:    cleanStr(req.body.status, 32),
      blockHash: cleanStr(req.body.blockHash, 128),
      gasFee:    toFiniteNumber(req.body.gasFee, { min: 0, max: 1e6 }).value || 0,
      contractProfit: toFiniteNumber(req.body.contractProfit, { min: 0, max: 1e9 }).value || 0,
      contractPrice:  toFiniteNumber(req.body.contractPrice, { min: 0, max: 1e9 }).value || 0,
    });

    await history.create({
      email, type: "Withdrawn", Status: "Success",
      valueEth: priceEth.value, valueUsd: amount.value,
      timestamp: Date.now(),
    });

    return res.json({ success: "Transaction logged." });
  } catch (err) {
    console.error("contractTwoTrxLogs error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

/** Atomic profit withdrawal for contract two. */
const getProfitTwo = async (req, res) => {
  try {
    const email = req.user.email;
    const amount = toFiniteNumber(req.body.amount, { min: 0.00000001, max: 1e9 });
    if (!amount.ok) {
      return res.status(400).json({ error: "Valid withdrawal amount is required." });
    }

    const result = await ContractTwo.updateOne(
      { email, contractProfit: { $gte: amount.value } },
      { $inc: { contractProfit: -amount.value } }
    );

    if (result.matchedCount === 0) {
      return res.status(400).json({ error: "Withdrawal amount exceeds available profit." });
    }

    return res.json({ success: true });
  } catch (err) {
    console.error("getProfitTwo error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Test / health check
// ─────────────────────────────────────────────────────────────────────────────

const tester = async (req, res) => {
  return res.status(200).json({ message: "API is running." });
};

// ─────────────────────────────────────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────────────────────────────────────

module.exports = {
  userInfo,
  pinCheck,
  loginUser,
  createPin,
  citizenId,
  pinVerify,
  tester,
  getAccounts,
  BNBWalletAuth,
  getProfitOne,
  getProfitTwo,
  tokenViews,
  googleLogin,
  registerUser,
  getProfile,
  getHistory,
  contractOne,
  contractTwo,
  BtcWalletAuth,
  fetchAllKyc,
  fetchKyc,
  getKycImage,
  ApproveKyc,
  DeleteKyc,
  DeclineKyc,
  Erc20WalletAuth,
  updateUserName,
  changePassword,
  getContractOne,
  getContractTwo,
  getNotification,
  pauseContractOne,
  pauseContractTwo,
  createNotification,
  contractOneCheck,
  contractTwoCheck,
  contractOneTrxLogs,
  contractTwoTrxLogs,
  reActivateContractOne,
  reActivateContractTwo,
  markNotificationsRead,
};
