import { NextResponse } from "next/server";
import { getPublicAccessConfig } from "@/lib/db";
import {
  PUBLIC_ACCESS_COOKIE,
  checkUnlockRateLimit,
  clearUnlockFailures,
  getClientIp,
  getPublicCodeOwnerEmail,
  isValidFourDigitPin,
  recordUnlockFailure,
  signPublicUnlockToken,
  verifyFourDigitPin,
} from "@/lib/public-access";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkUnlockRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many wrong attempts. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} minute(s).`,
      },
      { status: 429 },
    );
  }

  try {
    const body = (await request.json()) as { pin?: unknown };
    const pin = typeof body?.pin === "string" ? body.pin.trim() : "";
    if (!isValidFourDigitPin(pin)) {
      return NextResponse.json(
        { error: "Enter a 4-digit code." },
        { status: 400 },
      );
    }

    const config = await getPublicAccessConfig();
    if (!config.enabled || !config.pinHash || !config.pinVersion) {
      return NextResponse.json(
        {
          error: `Public view is locked. Ask ${getPublicCodeOwnerEmail()} to set a 4-digit code.`,
          code: "not_configured",
        },
        { status: 403 },
      );
    }

    if (!verifyFourDigitPin(pin, config.pinHash)) {
      recordUnlockFailure(ip);
      return NextResponse.json(
        { error: "Incorrect 4-digit code." },
        { status: 401 },
      );
    }

    clearUnlockFailures(ip);
    const token = signPublicUnlockToken(config.pinVersion);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(PUBLIC_ACCESS_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return response;
  } catch (err) {
    console.error("POST /api/public/unlock failed:", err);
    return NextResponse.json(
      { error: "Failed to verify unlock code" },
      { status: 500 },
    );
  }
}
