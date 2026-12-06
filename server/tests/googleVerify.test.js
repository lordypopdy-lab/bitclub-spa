const test = require("node:test");
const assert = require("node:assert");

process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";

// Re-require fresh each time we change fetch behaviour
const freshVerify = () => {
  delete require.cache[require.resolve("../utils/googleVerify")];
  return require("../utils/googleVerify").verifyGoogleIdToken;
};

const validPayload = {
  aud: "test-client-id.apps.googleusercontent.com",
  iss: "accounts.google.com",
  exp: Math.floor(Date.now() / 1000) + 3600,
  email: "User@Gmail.test",
  email_verified: "true",
  name: "Test User",
  picture: "https://lh3.googleusercontent.com/x",
  sub: "12345",
};

const stubFetch = (status, payload, headers = {}) => {
  global.fetch = async () => ({
    ok: status < 400,
    status,
    headers: { get: (name) => headers[name.toLowerCase()] || null },
    json: async () => payload,
  });
};

test("googleVerify: valid token returns normalized profile", async () => {
  const googleNow = Math.floor(Date.parse("Sun, 06 Dec 2026 04:09:20 GMT") / 1000);
  stubFetch(200, validPayload, { date: "Sun, 06 Dec 2026 04:09:20 GMT" });
  const verify = freshVerify();
  const out = await verify("valid.jwt.token");
  assert.strictEqual(out.email, "user@gmail.test"); // lowercased
  assert.strictEqual(out.name, "Test User");
  assert.strictEqual(out.picture, "https://lh3.googleusercontent.com/x");
  assert.strictEqual(out.sub, "12345");
});

test("googleVerify: skewed local clock does not reject a valid token (uses Google's Date header)", async () => {
  const realExp = Math.floor(Date.now() / 1000) + 3600; // valid in real time
  stubFetch(
    200,
    { ...validPayload, exp: String(realExp - 28800) }, // 8h "old" per a fast local clock
    { date: new Date((realExp - 28800) * 1000).toUTCString() }
  );
  const verify = freshVerify();
  const out = await verify("valid.jwt.token");
  assert.ok(out, "token valid against Google's server time must pass");
});

test("googleVerify: truly expired token (per Google's clock) is rejected", async () => {
  const googleNow = Math.floor(Date.now() / 1000); // header matches local; token expired
  stubFetch(
    200,
    { ...validPayload, exp: String(googleNow - 10) },
    { date: new Date(googleNow * 1000).toUTCString() }
  );
  const verify = freshVerify();
  assert.strictEqual(await verify("expired.jwt"), null);
});

test("googleVerify: token for a different OAuth client is rejected", async () => {
  stubFetch(200, { ...validPayload, aud: "someone-elses.apps.googleusercontent.com" });
  const verify = freshVerify();
  assert.strictEqual(await verify("valid.jwt.token"), null);
});

test("googleVerify: expired token is rejected", async () => {
  stubFetch(200, { ...validPayload, exp: Math.floor(Date.now() / 1000) - 10 });
  const verify = freshVerify();
  assert.strictEqual(await verify("expired.jwt"), null);
});

test("googleVerify: unverified email is rejected", async () => {
  stubFetch(200, { ...validPayload, email_verified: "false" });
  const verify = freshVerify();
  assert.strictEqual(await verify("unverified.jwt"), null);
});

test("googleVerify: wrong issuer is rejected", async () => {
  stubFetch(200, { ...validPayload, iss: "https://evil.example" });
  const verify = freshVerify();
  assert.strictEqual(await verify("evil.jwt"), null);
});

test("googleVerify: Google returning 400 (invalid signature) is rejected", async () => {
  stubFetch(400, { error: "invalid_token" });
  const verify = freshVerify();
  assert.strictEqual(await verify("forged.jwt"), null);
});

test("googleVerify: missing email is rejected", async () => {
  const { email, ...noEmail } = validPayload;
  stubFetch(200, noEmail);
  const verify = freshVerify();
  assert.strictEqual(await verify("noemail.jwt"), null);
});

test("googleVerify: missing/oversized credential input is rejected without a request", async () => {
  let called = false;
  global.fetch = async () => { called = true; };
  const verify = freshVerify();
  assert.strictEqual(await verify(null), null);
  assert.strictEqual(await verify(""), null);
  assert.strictEqual(await verify("x".repeat(5000)), null);
  assert.strictEqual(called, false);
});
