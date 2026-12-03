import assert from "node:assert/strict";
import test from "node:test";
import {
  canResendVerificationEmail,
  createEmailVerificationToken,
  hashEmailVerificationToken,
} from "../services/emailVerification.js";

test("verification tokens are random, hashed, and expire after 24 hours", () => {
  const first = createEmailVerificationToken();
  const second = createEmailVerificationToken();

  assert.match(first.token, /^[a-f0-9]{64}$/);
  assert.notEqual(first.token, second.token);
  assert.notEqual(first.tokenHash, first.token);
  assert.equal(first.tokenHash, hashEmailVerificationToken(first.token));
  assert.ok(first.expiresAt.getTime() > Date.now());
  assert.ok(first.expiresAt.getTime() <= Date.now() + 24 * 60 * 60 * 1000);
});

test("verification email resend is limited to once per 60 seconds", () => {
  const now = Date.now();
  assert.equal(canResendVerificationEmail(null, now), true);
  assert.equal(canResendVerificationEmail(new Date(now - 59_999), now), false);
  assert.equal(canResendVerificationEmail(new Date(now - 60_000), now), true);
});
