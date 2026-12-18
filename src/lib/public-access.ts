import crypto from "node:crypto";

export const PUBLIC_ACCESS_COOKIE = "stays_public_unlock";
const PUBLIC_UNLOCK_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_FAILURES = 8;

const globalForRateLimit = globalThis as unknown as {
  staysPublicPinAttempts?: Map<string, { count: number; resetAt: number }>;
};

function getAttemptStore() {
  if (!globalForRateLimit.staysPublicPinAttempts) {
    globalForRateLimit.staysPublicPinAttempts = new Map();
  }
  return globalForRateLimit.staysPublicPinAttempts;
}

export function getPublicCodeOwnerEmail(): string {
  return (
    process.env.PUBLIC_CODE_OWNER_EMAIL || "sikkimtours0031@gmail.com"
  )
    .trim()
    .toLowerCase();
}

export function isPublicCodeOwner(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === getPublicCodeOwnerEmail();
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

function getDerivedSecretKey(): Buffer {
  const baseSecret =
    process.env.PUBLIC_ACCESS_SECRET ||
    process.env.NEON_AUTH_COOKIE_SECRET ||
    process.env.DATABASE_URL;
  if (!baseSecret) {
    throw new Error(
      "Missing NEON_AUTH_COOKIE_SECRET or PUBLIC_ACCESS_SECRET for public PIN security.",
    );
  }
  return crypto
    .createHash("sha256")
    .update(`stays-public-pin:${baseSecret}`)
    .digest();
}

export function hashFourDigitPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyFourDigitPin(pin: string, storedHash: string): boolean {
  if (!isValidFourDigitPin(pin) || !storedHash.includes(":")) {
    return false;
  }
  const [salt, hashHex] = storedHash.split(":", 2);
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(pin, salt, 32);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function encryptFourDigitPin(pin: string): string {
  const key = getDerivedSecretKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(pin, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}.${tag.toString("hex")}.${ciphertext.toString("hex")}`;
}

export function decryptFourDigitPin(encrypted: string): string {
  if (!encrypted) return "";
  const parts = encrypted.split(".");
  if (parts.length !== 3) return "";
  try {
    const [ivHex, tagHex, dataHex] = parts;
    const key = getDerivedSecretKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivHex, "hex"),
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    const pin = plaintext.toString("utf8");
    return isValidFourDigitPin(pin) ? pin : "";
  } catch {
    return "";
  }
}

export function signPublicUnlockToken(
  pinVersion: string,
  nowMs: number = Date.now(),
): string {
  const expiresAt = nowMs + PUBLIC_UNLOCK_TTL_MS;
  const payload = `${expiresAt}.${pinVersion}`;
  const sig = crypto
    .createHmac("sha256", getDerivedSecretKey())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifyPublicUnlockToken(
  token: string | undefined | null,
  activePinVersion: string,
  nowMs: number = Date.now(),
): boolean {
  if (!token || !activePinVersion) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expiresStr, version, sigHex] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= nowMs) return false;
  if (version !== activePinVersion) return false;

  const payload = `${expiresStr}.${version}`;
  const expectedSig = crypto
    .createHmac("sha256", getDerivedSecretKey())
    .update(payload)
    .digest();
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sigHex, "hex");
  } catch {
    return false;
  }
  if (expectedSig.length !== actualSig.length) return false;
  return crypto.timingSafeEqual(expectedSig, actualSig);
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkUnlockRateLimit(
  ip: string,
  nowMs: number = Date.now(),
): { allowed: boolean; retryAfterSeconds: number } {
  const store = getAttemptStore();
  const entry = store.get(ip);
  if (!entry) return { allowed: true, retryAfterSeconds: 0 };
  if (entry.resetAt <= nowMs) {
    store.delete(ip);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= RATE_LIMIT_MAX_FAILURES) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - nowMs) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordUnlockFailure(ip: string, nowMs: number = Date.now()): void {
  const store = getAttemptStore();
  const entry = store.get(ip);
  if (!entry || entry.resetAt <= nowMs) {
    store.set(ip, { count: 1, resetAt: nowMs + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearUnlockFailures(ip: string): void {
  getAttemptStore().delete(ip);
}
