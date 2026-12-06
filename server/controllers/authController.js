const axios    = require("axios");
const crypto   = require("crypto");
const jwt      = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const { ethers }  = require("ethers");
const CoinKey     = require("coinkey");

const User             = require("../models/user");
const OtpModel         = require("../models/OtpModel");
const Admin            = require("../models/AdminModel/admin");
const history          = require("../models/history");
const PauseLogs        = require("../models/trxHistory");
const ContractTwo      = require("../models/contractTwo");
const Erc20Wallet      = require("../models/Erc20Wallet");
const BtcWallet        = require("../models/BtcWallet");
const BNBWallet        = require("../models/BNBWallet");
const UserSecurity     = require("../models/checkPin");
const UserContractOne  = require("../models/contractOne");
const NotificationModel  = require("../models/notification");
const notificationModel  = require("../models/notification");
const userInfomation     = require("../models/userInformation");

const { hashPassword, comparePassword } = require("../helpers/auth");
const { encryptKey, decryptKey, isEncrypted } = require("../utils/walletCrypto");

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Create a reusable nodemailer transporter. */
function createMailTransporter() {
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
}

/** Generates a random 6-digit OTP. */
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// ─────────────────────────────────────────────────────────────────────────────
// KYC Management  (admin-only — protected in routes)
// ─────────────────────────────────────────────────────────────────────────────

const DeclineKyc = async (req, res) => {
  try {
    const { kycDecline } = req.body;
    if (!kycDecline) return res.status(400).json({ error: "KYC ID required." });

    const result = await OtpModel.updateOne(
      { _id: kycDecline },
      { $set: { kycStatus: "Declined" } }
    );
    if (result.modifiedCount > 0) {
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

    const result = await OtpModel.deleteOne({ _id: kycAction });
    if (result.deletedCount > 0) {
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

    const result = await OtpModel.updateOne(
      { _id: kycApprove },
      { $set: { kycStatus: "Approved" } }
    );
    if (result.modifiedCount > 0) {
      return res.json({ success: "KYC approved successfully." });
    }
    return res.status(404).json({ error: "KYC record not found." });
  } catch (err) {
    console.error("ApproveKyc error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const fetchAllKyc = async (req, res) => {
  try {
    // Strip kycPic (base64 images can be large; admin dashboard should request individually)
    const kyc = await OtpModel.find({}, { kycPic: 0 });
    return res.json({ kyc });
  } catch (err) {
    console.error("fetchAllKyc error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const fetchKyc = async (req, res) => {
  try {
    // req.user.email is set by requireAuth + requireSelf — safe to use directly
    const email = req.user.email;
    const record = await OtpModel.findOne({ email });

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
// OTP  (email verification for password-reset / registration confirm)
// ─────────────────────────────────────────────────────────────────────────────

const getOTP = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: "Email is required." });

    const otp = generateOTP();

    // Hash the OTP before storing so the plaintext is never persisted
    const hashedOtp = await hashPassword(otp);

    const existing = await OtpModel.findOne({ email });
    if (existing) {
      await OtpModel.updateOne(
        { email },
        { $set: { Otp: hashedOtp, status: "Pending", otpCreatedAt: new Date() } }
      );
    } else {
      await OtpModel.create({
        email,
        Otp: hashedOtp,
        status: "Pending",
        otpCreatedAt: new Date(),
      });
    }

    const transporter = createMailTransporter();
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject: "Your BITCLUB Verification Code",
      text: `Your verification code is: ${otp}\n\nThis code expires in 15 minutes.\n\nIf you did not request this, please ignore this email.`,
    });

    // ✅ OTP is NOT returned in the response
    return res.json({ message: "OTP sent successfully." });
  } catch (err) {
    console.error("getOTP error:", err.message);
    return res.status(500).json({ error: "Failed to send OTP. Please try again." });
  }
};

const verifyOtp = async (req, res) => {
  try {
    const { otp, email } = req.body;

    if (!otp || !email) {
      return res.status(400).json({ error: "Email and OTP are required." });
    }

    const record = await OtpModel.findOne({ email });
    if (!record || !record.Otp) {
      return res.status(400).json({ error: "No OTP found for this email. Request a new one." });
    }

    // Check expiry (15 minutes)
    const created = record.otpCreatedAt || record._id.getTimestamp();
    if (Date.now() - new Date(created).getTime() > 15 * 60 * 1000) {
      return res.status(400).json({ error: "OTP has expired. Please request a new one." });
    }

    const match = await comparePassword(otp, record.Otp);
    if (!match) {
      return res.status(400).json({ error: "Incorrect OTP. Please check your email." });
    }

    await OtpModel.updateOne({ email }, { $set: { status: "Verified" } });
    return res.json({ success: "OTP verified successfully." });
  } catch (err) {
    console.error("verifyOtp error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const fetchOTP = async (req, res) => {
  try {
    const email = req.user.email; // from requireAuth
    const record = await OtpModel.findOne({ email });

    if (record?.status === "Verified") return res.json({ status: "Verified" });
    return res.json({ status: "Unverified" });
  } catch (err) {
    console.error("fetchOTP error:", err.message);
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
    if (!email || !email.trim()) {
      return res.status(400).json({ error: "Email is required." });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }
    if (password !== comfirmPassword) {
      return res.status(400).json({ error: "Passwords do not match." });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const hashedPassword = await hashPassword(password);
    const user = await User.create({
      picture: "",
      citizenId: "",
      verification: "Unverified",
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      NotificationSeen: 0,
    });

    // Best-effort admin counter update — don't block registration on failure
    Admin.updateOne(
      { adminEmail: "bitclubcontract@gmail.com" },
      { $inc: { totalUser: 1 } }
    ).catch((e) => console.error("Admin counter update failed:", e.message));

    // Return minimal user info — no password, no internal fields
    return res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      verification: user.verification,
      NotificationSeen: user.NotificationSeen,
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

    const token = jwt.sign(
      { id: user._id, email: user.email, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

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
  } catch (err) {
    console.error("loginUser error:", err.message);
    return res.status(500).json({ error: "Login failed. Please try again." });
  }
};

const googleLogin = async (req, res) => {
  try {
    const { email, name, picture } = req.body;

    if (!email || !name) {
      return res.status(400).json({ error: "Google sign-in data is incomplete." });
    }

    let user = await User.findOne({ email: email.toLowerCase().trim() });

    if (user) {
      // Update profile info from Google
      await User.updateOne(
        { email: user.email },
        { $set: { name, picture } }
      );
      user.name    = name;
      user.picture = picture;
    } else {
      user = await User.create({
        picture,
        citizenId: "",
        verification: "Unverified",
        name,
        email: email.toLowerCase().trim(),
        NotificationSeen: 0,
      });

      Admin.updateOne(
        { adminEmail: "bitclubcontract@gmail.com" },
        { $inc: { totalUser: 1 } }
      ).catch((e) => console.error("Admin counter update failed:", e.message));
    }

    const token = jwt.sign(
      { id: user._id, email: user.email, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res
      .cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      })
      .json({
        _id: user._id,
        name: user.name,
        email: user.email,
        picture: user.picture,
        verification: user.verification,
        NotificationSeen: user.NotificationSeen,
      });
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
      { $set: { name: name.trim() } }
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

    // FIX: was using undeclared `hashNew` (implicit global)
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
// KYC Submission
// ─────────────────────────────────────────────────────────────────────────────

const citizenId = async (req, res) => {
  try {
    const email  = req.user.email;
    const { imgSrc } = req.body;

    if (!imgSrc) return res.status(400).json({ error: "ID image is required." });

    const record = await OtpModel.findOne({ email });
    if (record) {
      await OtpModel.updateOne(
        { email },
        { $set: { kycStatus: "Inreview", kycPic: imgSrc } }
      );
    } else {
      await OtpModel.create({
        email,
        Otp: "",
        status: "Unverified",
        kycStatus: "Inreview",
        kycPic: imgSrc,
      });
    }

    await userInfomation.updateOne({ email }, { $set: { IdProfile: imgSrc } });
    await User.updateOne(
      { email },
      { $set: { citizenId: imgSrc, verification: "Inreview" } }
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
    const notificationList = await notificationModel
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
 * Called when the user opens the notification panel.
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

    // Increment unread counter
    await User.updateOne({ email }, { $inc: { NotificationSeen: 1 } });

    // For send transactions, also create a history record
    if (For === "sendSuccess" && valueSend && amount) {
      await history.create({
        email,
        type:      "Sent",
        Status:    "Success",
        valueEth:  valueSend,
        valueUsd:  Number(amount),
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
      "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd"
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
// ─────────────────────────────────────────────────────────────────────────────

const contractOne = async (req, res) => {
  try {
    const email = req.user.email;
    const {
      to, from, name, gasFee, status, contractPrice, contractProfit,
      cumulativeGasUsed, blockNumber, blockHash, transactionHash, priceUsd,
    } = req.body;

    const existing = await UserContractOne.findOne({ email });
    if (existing) {
      return res.json({ activated: true, success: "Contract already activated." });
    }

    function setExpirationDate() {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      return d;
    }

    const created = await UserContractOne.create({
      to, from, email, name, gasFee, status,
      contractPrice, contractProfit, cumulativeGasUsed,
      blockNumber, blockHash, transactionHash, priceUsd,
      tmp: new Date(), minWithrawalDate: setExpirationDate(),
    });

    await history.create({
      email, type: "Deposite", Status: "Success",
      valueEth: contractPrice, valueUsd: priceUsd,
      timestamp: Date.now(),
    });

    // Distribute profit among active contracts
    const admin = await Admin.findOne({ adminEmail: "bitclubcontract@gmail.com" });
    if (admin) {
      const profitShare = (contractPrice * admin.IncreasePercent) /
        Math.max(1, await UserContractOne.countDocuments({ status: "Activated" }));
      await UserContractOne.updateMany({ status: "Activated" }, { $inc: { contractProfit: profitShare } });
      await Admin.updateOne(
        { adminEmail: "bitclubcontract@gmail.com" },
        { $inc: { totalContractOne: 1, totalContractProfit: profitShare } }
      );
    } else {
      await Admin.create({
        totalUser: 1, totalContractOne: 1, totalContractTwo: 0,
        adminName: "Bitclub", adminEmail: "bitclubcontract@gmail.com",
        totalContractProfit: 0, contractOnePrice: contractPrice,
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
    const {
      to, from, name, gasFee, status, contractPrice, contractProfit,
      cumulativeGasUsed, blockNumber, blockHash, transactionHash, priceUsd,
    } = req.body;

    function setExpirationDate() {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      return d;
    }

    await UserContractOne.updateOne(
      { email },
      {
        $set: {
          to, from, name, gasFee, status, contractPrice, contractProfit,
          cumulativeGasUsed, blockNumber, blockHash, transactionHash,
          tmp: new Date(), minWithrawalDate: setExpirationDate(),
        },
      }
    );

    await history.create({
      email, type: "Deposite", Status: "Success",
      valueEth: contractPrice, valueUsd: priceUsd,
      timestamp: Date.now(),
    });

    const admin = await Admin.findOne({ adminEmail: "bitclubcontract@gmail.com" });
    if (admin) {
      const profitShare = (contractPrice * admin.IncreasePercent) /
        Math.max(1, await UserContractOne.countDocuments({ status: "Activated" }));
      await UserContractOne.updateMany({ status: "Activated" }, { $inc: { contractProfit: profitShare } });
      await Admin.updateOne(
        { adminEmail: "bitclubcontract@gmail.com" },
        { $inc: { totalContractProfit: profitShare } }
      );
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
    const {
      name, amount, to, from, blockNumber, transactionHash,
      status, blockHash, gasFee, contractProfit, contractPrice, priceEth,
    } = req.body;

    await PauseLogs.create({
      name, email, amount, to, from, blockNumber,
      transactionHash, status, blockHash, gasFee, contractProfit, contractPrice,
    });

    await history.create({
      email, type: "Withdrawn", Status: "Success",
      valueEth: priceEth, valueUsd: amount,
      timestamp: Date.now(),
    });

    return res.json({ success: "Transaction logged." });
  } catch (err) {
    console.error("contractOneTrxLogs error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const getProfitOne = async (req, res) => {
  try {
    const email = req.user.email;
    const { amount } = req.body;

    if (!amount || isNaN(Number(amount))) {
      return res.status(400).json({ error: "Valid withdrawal amount is required." });
    }

    const contract = await UserContractOne.findOne({ email });
    if (!contract) return res.status(404).json({ error: "Contract not found." });

    const remaining = contract.contractProfit - Number(amount);
    if (remaining < 0) {
      return res.status(400).json({ error: "Withdrawal amount exceeds available profit." });
    }

    await UserContractOne.updateOne({ email }, { $set: { contractProfit: remaining } });
    return res.json({ success: true });
  } catch (err) {
    console.error("getProfitOne error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Contract Two
// ─────────────────────────────────────────────────────────────────────────────

const contractTwo = async (req, res) => {
  try {
    const email = req.user.email;
    const {
      to, from, name, gasFee, status, contractPrice, contractProfit,
      cumulativeGasUsed, blockNumber, blockHash, transactionHash, priceUsd,
    } = req.body;

    const existing = await ContractTwo.findOne({ email });
    if (existing) {
      return res.json({ activated: true, success: "Contract already activated." });
    }

    function setExpirationDate() {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      return d;
    }

    const created = await ContractTwo.create({
      to, from, email, name, gasFee, status,
      contractPrice, contractProfit, cumulativeGasUsed,
      blockNumber, blockHash, transactionHash, priceUsd,
      tmp: new Date(), minWithrawalDate: setExpirationDate(),
    });

    await history.create({
      email, type: "Deposite", Status: "Success",
      valueEth: contractPrice, valueUsd: priceUsd,
      timestamp: Date.now(),
    });

    const admin = await Admin.findOne({ adminEmail: "bitclubcontract@gmail.com" });
    if (admin) {
      const profitShare = (contractPrice * admin.IncreasePercent) /
        Math.max(1, await ContractTwo.countDocuments({ status: "Activated" }));
      await ContractTwo.updateMany({ status: "Activated" }, { $inc: { contractProfit: profitShare } });
      await Admin.updateOne(
        { adminEmail: "bitclubcontract@gmail.com" },
        { $inc: { totalContractTwo: 1, totalContractProfit: profitShare } }
      );
    } else {
      await Admin.create({
        totalUser: 1, totalContractOne: 0, totalContractTwo: 1,
        adminName: "Bitclub", adminEmail: "bitclubcontract@gmail.com",
        totalContractProfit: 0, contractOnePrice: 0,
        contractTwoPrice: contractPrice, marketCap: 0, IncreasePercent: 0.15,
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
    const {
      to, from, name, gasFee, status, contractPrice, contractProfit,
      cumulativeGasUsed, blockNumber, blockHash, transactionHash, priceUsd,
    } = req.body;

    function setExpirationDate() {
      const d = new Date();
      d.setDate(d.getDate() + 2);
      return d;
    }

    await ContractTwo.updateOne(
      { email },
      {
        $set: {
          to, from, name, gasFee, status, contractPrice, contractProfit,
          cumulativeGasUsed, blockNumber, blockHash, transactionHash,
          tmp: new Date(), minWithrawalDate: setExpirationDate(),
        },
      }
    );

    await history.create({
      email, type: "Deposite", Status: "Success",
      valueEth: contractPrice, valueUsd: priceUsd,
      timestamp: Date.now(),
    });

    const admin = await Admin.findOne({ adminEmail: "bitclubcontract@gmail.com" });
    if (admin) {
      const profitShare = (contractPrice * admin.IncreasePercent) /
        Math.max(1, await ContractTwo.countDocuments({ status: "Activated" }));
      await ContractTwo.updateMany({ status: "Activated" }, { $inc: { contractProfit: profitShare } });
      await Admin.updateOne(
        { adminEmail: "bitclubcontract@gmail.com" },
        { $inc: { totalContractProfit: profitShare } }
      );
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
    const {
      name, amount, to, from, blockNumber, transactionHash,
      status, blockHash, gasFee, contractProfit, contractPrice, priceEth,
    } = req.body;

    await PauseLogs.create({
      name, email, amount, to, from, blockNumber,
      transactionHash, status, blockHash, gasFee, contractProfit, contractPrice,
    });

    await history.create({
      email, type: "Withdrawn", Status: "Success",
      valueEth: priceEth, valueUsd: amount,
      timestamp: Date.now(),
    });

    return res.json({ success: "Transaction logged." });
  } catch (err) {
    console.error("contractTwoTrxLogs error:", err.message);
    return res.status(500).json({ error: "Server error." });
  }
};

const getProfitTwo = async (req, res) => {
  try {
    const email = req.user.email;
    const { amount } = req.body;

    if (!amount || isNaN(Number(amount))) {
      return res.status(400).json({ error: "Valid withdrawal amount is required." });
    }

    const contract = await ContractTwo.findOne({ email });
    if (!contract) return res.status(404).json({ error: "Contract not found." });

    const remaining = contract.contractProfit - Number(amount);
    if (remaining < 0) {
      return res.status(400).json({ error: "Withdrawal amount exceeds available profit." });
    }

    await ContractTwo.updateOne({ email }, { $set: { contractProfit: remaining } });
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
  getOTP,
  fetchKyc,
  fetchOTP,
  verifyOtp,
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
