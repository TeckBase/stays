import assert from "node:assert/strict";
import test from "node:test";
import {
  checkUnlockRateLimit,
  clearUnlockFailures,
  decryptFourDigitPin,
  encryptFourDigitPin,
  hashFourDigitPin,
  isPublicCodeOwner,
  isValidFourDigitPin,
  recordUnlockFailure,
  signPublicUnlockToken,
  verifyFourDigitPin,
  verifyPublicUnlockToken,
} from "../src/lib/public-access.ts";

process.env.PUBLIC_ACCESS_SECRET = "test-secret-for-public-access-32chars!!";

test("Validates 4-digit numeric PINs and owner email", () => {
  assert.equal(isValidFourDigitPin("4829"), true);
  assert.equal(isValidFourDigitPin("0007"), true);
  assert.equal(isValidFourDigitPin("123"), false);
  assert.equal(isValidFourDigitPin("12345"), false);
  assert.equal(isValidFourDigitPin("12a4"), false);

  assert.equal(isPublicCodeOwner("sikkimtours0031@gmail.com"), true);
  assert.equal(isPublicCodeOwner("  SIKKIMTOURS0031@GMAIL.COM "), true);
  assert.equal(isPublicCodeOwner("other@example.com"), false);
  assert.equal(isPublicCodeOwner(null), false);
});

test("Hashes, encrypts, and verifies 4-digit PIN cleanly", () => {
  const hash = hashFourDigitPin("4829");
  assert.equal(verifyFourDigitPin("4829", hash), true);
  assert.equal(verifyFourDigitPin("0000", hash), false);

  const encrypted = encryptFourDigitPin("4829");
  assert.notEqual(encrypted, "4829");
  assert.equal(decryptFourDigitPin(encrypted), "4829");
});

test("Signs unlock cookie tokens and invalidates when PIN version changes", () => {
  const now = 1_700_000_000_000;
  const token = signPublicUnlockToken("ver-1", now);

  assert.equal(verifyPublicUnlockToken(token, "ver-1", now + 10_000), true);
  assert.equal(verifyPublicUnlockToken(token, "ver-2", now + 10_000), false);
  assert.equal(
    verifyPublicUnlockToken(token, "ver-1", now + 25 * 60 * 60 * 1000),
    false,
  );
  assert.equal(verifyPublicUnlockToken("tampered.ver-1.bad", "ver-1", now), false);
});

test("Rate-limits repeated failed PIN attempts per IP", () => {
  const ip = "203.0.113.42";
  const now = 1_700_000_000_000;
  clearUnlockFailures(ip);

  for (let i = 0; i < 8; i++) {
    assert.equal(checkUnlockRateLimit(ip, now).allowed, true);
    recordUnlockFailure(ip, now);
  }
  const blocked = checkUnlockRateLimit(ip, now + 1000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  clearUnlockFailures(ip);
  assert.equal(checkUnlockRateLimit(ip, now + 2000).allowed, true);
});
