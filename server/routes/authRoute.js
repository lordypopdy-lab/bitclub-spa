const express = require("express");
const router  = express.Router();

const {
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
  getKycImage,
  Erc20WalletAuth,
  BtcWalletAuth,
  BNBWalletAuth,
  markNotificationsRead,
} = require("../controllers/authController");

const { requireAuth, requireSelf, requireAdmin } = require("../middlewares/auth");
const {
  authLimiter,
  sensitiveLimiter,
  walletLimiter,
} = require("../middlewares/rateLimit");

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC — Auth (rate-limited). Registration and login are direct
// email+password — the OTP flow has been removed.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/login",       authLimiter, loginUser);
router.post("/loginGoogle", authLimiter, googleLogin);
router.post("/register",    authLimiter, registerUser);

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
// AUTHENTICATED — KYC (user side)
// ─────────────────────────────────────────────────────────────────────────────
router.post("/citizenId", requireAuth, requireSelf, sensitiveLimiter, citizenId);
router.post("/fetchKyc",  requireAuth, requireSelf, fetchKyc);

// ─────────────────────────────────────────────────────────────────────────────
// AUTHENTICATED — Wallets & Accounts
// ─────────────────────────────────────────────────────────────────────────────
router.post("/getAccounts",     requireAuth, requireSelf, walletLimiter, getAccounts);
router.post("/BNBWalletAuth",   requireAuth, requireSelf, walletLimiter, BNBWalletAuth);
router.post("/BtcWalletAuth",   requireAuth, requireSelf, walletLimiter, BtcWalletAuth);
router.post("/Erc20WalletAuth", requireAuth, requireSelf, walletLimiter, Erc20WalletAuth);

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
// ADMIN — KYC management. Every route requires requireAuth + requireAdmin;
// ordinary authenticated users receive 403.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/fetchAllKyc",      requireAuth, requireAdmin, fetchAllKyc);
router.post("/kycImage",       requireAuth, requireAdmin, getKycImage);
router.post("/approveKyc",     requireAuth, requireAdmin, ApproveKyc);
router.post("/declineKyc",     requireAuth, requireAdmin, DeclineKyc);
router.post("/deleteKyc",      requireAuth, requireAdmin, DeleteKyc);

module.exports = router;
