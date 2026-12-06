const test = require("node:test");
const assert = require("node:assert");

// Smoke test: the whole controller graph must load with no reference errors
// and every route handler it exports must be a function.
const controller = require("../controllers/authController");

const expectedExports = [
  "registerUser", "loginUser", "googleLogin",
  "getProfile", "userInfo", "updateUserName", "changePassword",
  "pinCheck", "createPin", "pinVerify",
  "citizenId", "fetchKyc",
  "fetchAllKyc", "getKycImage", "ApproveKyc", "DeclineKyc", "DeleteKyc",
  "getAccounts", "BtcWalletAuth", "Erc20WalletAuth", "BNBWalletAuth",
  "contractOne", "contractTwo", "getProfitOne", "getProfitTwo",
  "getHistory", "getNotification", "createNotification", "markNotificationsRead",
  "tokenViews", "tester",
];

test("authController exports all expected handlers as functions", () => {
  expectedExports.forEach((name) => {
    assert.strictEqual(typeof controller[name], "function", `${name} must be a function`);
  });
});

test("OTP handlers are fully removed from the controller", () => {
  assert.strictEqual(controller.getOTP, undefined);
  assert.strictEqual(controller.verifyOtp, undefined);
  assert.strictEqual(controller.fetchOTP, undefined);
});

test("routes: no OTP endpoints remain, admin routes are protected", async () => {
  const routeSource = require("fs")
    .readFileSync(require("path").join(__dirname, "../routes/authRoute.js"), "utf8");

  assert.ok(!routeSource.includes("getOTP"));
  assert.ok(!routeSource.includes("verifyOtp"));
  assert.ok(!routeSource.includes("fetchOTP"));
  assert.ok(!routeSource.includes("otpLimiter"));

  const routeLines = routeSource.split("\n").filter((l) => l.trim().startsWith("router."));
  const adminRoutes = ["fetchAllKyc", "kycImage", "approveKyc", "declineKyc", "deleteKyc"];
  adminRoutes.forEach((name) => {
    const line = routeLines.find((l) => l.includes(name));
    assert.ok(line, `${name} route must exist`);
    assert.ok(
      line.includes("requireAdmin"),
      `${name} route must be protected by requireAdmin — got: ${line.trim()}`
    );
  });
});
