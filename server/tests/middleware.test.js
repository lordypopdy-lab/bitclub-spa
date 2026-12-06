const test = require("node:test");
const assert = require("node:assert");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
process.env.ADMIN_EMAILS = "owner@bitclub.test";

const User = require("../models/user");

// Stub the DB lookup requireAuth performs — keeps these tests unit-level.
let userRecord = null;
User.findOne = async () => userRecord;

const { requireAuth, requireSelf, requireAdmin } = require("../middlewares/auth");

const makeRes = () => {
  let resolveFn;
  const res = {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; resolveFn && resolveFn(); return this; },
    onResolve(fn) { resolveFn = fn; },
  };
  return res;
};

// Runs a middleware and resolves when it either calls next() or responds.
const runMiddleware = (mw, req) => {
  let res;
  return new Promise((resolve) => {
    res = makeRes();
    res.onResolve(() => resolve({ res, nexted: false }));
    mw(req, res, () => resolve({ res, nexted: true }));
  });
};

const tokenFor = (payload) =>
  jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "1h" });

// ── requireAuth ──────────────────────────────────────────────────────────────

test("requireAuth: valid token attaches req.user with role from DB", async () => {
  userRecord = { role: "admin", name: "Owner" };
  const req = {
    cookies: { token: tokenFor({ id: "1", email: "a@bitclub.test", name: "A" }) },
  };
  const { res } = await runMiddleware(requireAuth, req);
  assert.strictEqual(req.user.email, "a@bitclub.test");
  assert.strictEqual(req.user.role, "admin");
  assert.strictEqual(res.statusCode, null);
});

test("requireAuth: missing token -> 401", async () => {
  userRecord = null;
  const req = { cookies: {} };
  const { res } = await runMiddleware(requireAuth, req);
  assert.strictEqual(res.statusCode, 401);
});

test("requireAuth: tampered/invalid token -> 401", async () => {
  const req = { cookies: { token: "not.a.jwt" } };
  const { res } = await runMiddleware(requireAuth, req);
  assert.strictEqual(res.statusCode, 401);
});

test("requireAuth: user with no DB record falls back to role 'user'", async () => {
  userRecord = null; // findOne returns null
  const req = {
    cookies: { token: tokenFor({ id: "2", email: "b@bitclub.test", name: "B" }) },
  };
  const { res } = await runMiddleware(requireAuth, req);
  assert.strictEqual(req.user.role, "user");
});

// ── requireSelf ──────────────────────────────────────────────────────────────

test("requireSelf: body email must match token email", async () => {
  const req = { user: { email: "a@bitclub.test" }, body: { email: "A@BITCLUB.TEST" } };
  const { nexted } = await runMiddleware(requireSelf, req);
  assert.strictEqual(nexted, true);
});

test("requireSelf: other user's email -> 403", async () => {
  const req = { user: { email: "a@bitclub.test" }, body: { email: "victim@bitclub.test" } };
  const { res } = await runMiddleware(requireSelf, req);
  assert.strictEqual(res.statusCode, 403);
});

test("requireSelf: missing email -> 400", async () => {
  const req = { user: { email: "a@bitclub.test" }, body: {} };
  const { res } = await runMiddleware(requireSelf, req);
  assert.strictEqual(res.statusCode, 400);
});

// ── requireAdmin ─────────────────────────────────────────────────────────────

test("requireAdmin: role admin is allowed", async () => {
  const req = { user: { email: "x@bitclub.test", role: "admin" } };
  const { res, nexted } = await runMiddleware(requireAdmin, req);
  assert.strictEqual(nexted, true);
  assert.strictEqual(res.statusCode, null);
});

test("requireAdmin: ordinary user is rejected with 403", async () => {
  const req = { user: { email: "x@bitclub.test", role: "user" } };
  const { res } = await runMiddleware(requireAdmin, req);
  assert.strictEqual(res.statusCode, 403);
  assert.match(res.body.error, /Administrator/);
});

test("requireAdmin: no role set is rejected", async () => {
  const req = { user: { email: "x@bitclub.test" } };
  const { res } = await runMiddleware(requireAdmin, req);
  assert.strictEqual(res.statusCode, 403);
});

test("requireAdmin: email in ADMIN_EMAILS env is allowed (bootstrap)", async () => {
  const req = { user: { email: "owner@bitclub.test", role: "user" } };
  const { nexted } = await runMiddleware(requireAdmin, req);
  assert.strictEqual(nexted, true);
});

test("requireAdmin: unlisted email is rejected even with role user", async () => {
  const req = { user: { email: "nobody@bitclub.test", role: "user" } };
  const { res } = await runMiddleware(requireAdmin, req);
  assert.strictEqual(res.statusCode, 403);
});
