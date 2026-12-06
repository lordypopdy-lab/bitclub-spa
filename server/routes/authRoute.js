const express = require("express");
const router  = express.Router();

const {
  getOTP,
  registerUser,
  userInfo,
  pinCheck,
  citizenId,
  loginUser,
  createPin,
  tokenViews,
  getProfile,
  getAccounts,
  getHistory,
  contractOne,
  getContractOne,
  updateUserName,
  changePassword,
  contractOneCheck,
  pinVerify,
  verifyOtp,
  fetchOTP,
  fetchKyc,
  googleLogin,
  createNotification,
  pauseContractOne,
  contractOneTrxLogs,
  reActivateContractOne,
  getNotification,
  reActivateContractTwo,
  contractTwo,
  getContractTwo,
  contractTwoTrxLogs,
  contractTwoCheck,
  pauseContractTwo,
  getProfitOne,
  getProfitTwo,
  tester,
  ApproveKyc,
  DeclineKyc,
  DeleteKyc,
  fetchAllKyc,
  Erc20WalletAuth,
  BtcWalletAuth,
  BNBWalletAuth,
  markNotificationsRead,
} = require("../controllers/authController");

const { requireAuth, requireSelf } = require("../middlewares/auth");
const {
  authLimiter,
  otpLimiter,
  sensitiveLimiter,
  walletLimiter,
} = require("../middlewares/rateLimit");

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC — Auth (rate-limited)
// ─────────────────────────────────────────────────────────────────────────────
router.post("/login",       authLimiter, loginUser);
router.post("/loginGoogle", authLimiter, googleLogin);
router.post("/register",    authLimiter, registerUser);

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC — OTP (tighter rate limit; no auth required — used for password reset
// and email verification before login)
// ─────────────────────────────────────────────────────────────────────────────
router.post("/getOTP",    otpLimiter, getOTP);
router.post("/verifyOtp", otpLimiter, verifyOtp);

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC — Token list
// ─────────────────────────────────────────────────────────────────────────────
router.get("/tokens", tokenViews);

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC — Health check
// ─────────────────────────────────────────────────────────────────────────────
router.get("/tester", tester);

// ─────────────────────────────────────────────────────────────────────────────
// AUTHENTICATED — User profile & settings
// requireSelf ensures the email in the body matches the JWT
// ─────────────────────────────────────────────────────────────────────────────
router.post("/profile",         requireAuth, requireSelf, getProfile);
router.post("/userInfo",        requireAuth, requireSelf, userInfo);
router.post("/nameUpdate",      requireAuth, requireSelf, updateUserName);
router.post("/changePassword",  requireAuth, requireSelf, sensitiveLimiter, changePassword);
router.post("/fetchOTP",        requireAuth, requireSelf, fetchOTP);

// ─────────────────────────────────────────────────────────────────────────────
// AUTHENTICATED — PIN
// ─────────────────────────────────────────────────────────────────────────────
router.post("/pinCheck",    requireAuth, requireSelf, pinCheck);
router.post("/createPin",   requireAuth, requireSelf, sensitiveLimiter, createPin);
router.post("/pinVerify",   requireAuth, requireSelf, sensitiveLimiter, pinVerify);

// ─────────────────────────────────────────────────────────────────────────────
// AUTHENTICATED — History & Notifications
// ─────────────────────────────────────────────────────────────────────────────
router.post("/getHistory",             requireAuth, requireSelf, getHistory);
router.post("/getNotification",        requireAuth, requireSelf, getNotification);
router.post("/notification",           requireAuth, requireSelf, createNotification);
router.post("/markNotificationsRead",  requireAuth, requireSelf, markNotificationsRead);

// ─────────────────────────────────────────────────────────────────────────────
// AUTHENTICATED — KYC
// ─────────────────────────────────────────────────────────────────────────────
router.post("/citizenId", requireAuth, requireSelf, sensitiveLimiter, citizenId);
router.post("/fetchKyc",  requireAuth, requireSelf, fetchKyc);

// ─────────────────────────────────────────────────────────────────────────────
// AUTHENTICATED — Wallets & Accounts
// ─────────────────────────────────────────────────────────────────────────────
router.post("/getAccounts",    requireAuth, requireSelf, walletLimiter, getAccounts);
router.post("/BNBWalletAuth",  requireAuth, requireSelf, walletLimiter, BNBWalletAuth);
router.post("/BtcWalletAuth",  requireAuth, requireSelf, walletLimiter, BtcWalletAuth);
router.post("/Erc20WalletAuth",requireAuth, requireSelf, walletLimiter, Erc20WalletAuth);

// ─────────────────────────────────────────────────────────────────────────────
// AUTHENTICATED — Contract One
// ─────────────────────────────────────────────────────────────────────────────
router.post("/contractOne",           requireAuth, requireSelf, contractOne);
router.post("/getContractOne",        requireAuth, requireSelf, getContractOne);
router.post("/contractOneCheck",      requireAuth, requireSelf, contractOneCheck);
router.post("/pauseContractOne",      requireAuth, requireSelf, pauseContractOne);
router.post("/reActivateContractOne", requireAuth, requireSelf, reActivateContractOne);
router.post("/setContractOneLogs",    requireAuth, requireSelf, contractOneTrxLogs);
router.post("/getProfitOne",          requireAuth, requireSelf, getProfitOne);

// ─────────────────────────────────────────────────────────────────────────────
// AUTHENTICATED — Contract Two
// ─────────────────────────────────────────────────────────────────────────────
router.post("/contractTwo",           requireAuth, requireSelf, contractTwo);
router.post("/getContractTwo",        requireAuth, requireSelf, getContractTwo);
router.post("/contractTwoCheck",      requireAuth, requireSelf, contractTwoCheck);
router.post("/pauseContractTwo",      requireAuth, requireSelf, pauseContractTwo);
router.post("/reActivateContractTwo", requireAuth, requireSelf, reActivateContractTwo);
router.post("/setContractTwoLogs",    requireAuth, requireSelf, contractTwoTrxLogs);
router.post("/getProfitTwo",          requireAuth, requireSelf, getProfitTwo);

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN — KYC management
// TODO: replace requireAuth with a proper requireAdmin middleware once an
// admin role is added to the User schema.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/fetchAllKyc",   requireAuth, fetchAllKyc);
router.post("/approveKyc",   requireAuth, ApproveKyc);
router.post("/declineKyc",   requireAuth, DeclineKyc);
router.post("/deleteKyc",    requireAuth, DeleteKyc);

module.exports = router;
