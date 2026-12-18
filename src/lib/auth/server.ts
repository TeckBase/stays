import { NextResponse } from "next/server";
import { createNeonAuth } from "@neon/auth/next/server";

type NeonAuthInstance = ReturnType<typeof createNeonAuth>;

let cachedAuth: NeonAuthInstance | null = null;

export function getAuth(): NeonAuthInstance {
  if (!cachedAuth) {
    const baseUrl = process.env.NEON_AUTH_BASE_URL;
    const secret = process.env.NEON_AUTH_COOKIE_SECRET;
    if (!baseUrl) {
      throw new Error(
        "NEON_AUTH_BASE_URL is not configured. Set it in .env.local or your deployment environment.",
      );
    }
    if (!secret || secret.length < 32) {
      throw new Error(
        "NEON_AUTH_COOKIE_SECRET must be at least 32 characters long.",
      );
    }
    cachedAuth = createNeonAuth({
      baseUrl,
      cookies: { secret },
    });
  }
  return cachedAuth;
}

export function isEmailAllowed(email: string | null | undefined): boolean {
  const raw = process.env.ALLOWED_AUTH_EMAILS ?? "";
  const allowed = raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return true;
  if (!email) return false;
  return allowed.includes(email.trim().toLowerCase());
}

export async function getAuthorizedSession() {
  const { data: session, error } = await getAuth().getSession();
  if (error || !session?.user) {
    return { session: null, forbidden: false };
  }
  if (!isEmailAllowed(session.user.email)) {
    return { session: null, forbidden: true };
  }
  return { session, forbidden: false };
}

export async function requireApiSession() {
  try {
    const { session, forbidden } = await getAuthorizedSession();
    if (forbidden) {
      return {
        session: null,
        errorResponse: NextResponse.json(
          { error: "Access denied for this account" },
          { status: 403 },
        ),
      };
    }
    if (!session) {
      return {
        session: null,
        errorResponse: NextResponse.json(
          { error: "Authentication required" },
          { status: 401 },
        ),
      };
    }
    return { session, errorResponse: null };
  } catch (err) {
    console.error("Auth check failed:", err);
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "Authentication unavailable" },
        { status: 503 },
      ),
    };
  }
}
