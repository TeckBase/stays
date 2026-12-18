import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/server";
import {
  disablePublicAccess,
  getPublicAccessConfig,
  setPublicAccessPin,
} from "@/lib/db";
import {
  decryptFourDigitPin,
  getPublicCodeOwnerEmail,
  isPublicCodeOwner,
  isValidFourDigitPin,
} from "@/lib/public-access";

export const dynamic = "force-dynamic";

export async function GET() {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  try {
    const config = await getPublicAccessConfig();
    const isOwner = isPublicCodeOwner(session?.user?.email);
    return NextResponse.json({
      ownerEmail: getPublicCodeOwnerEmail(),
      isOwner,
      enabled: config.enabled,
      pin: isOwner && config.enabled ? decryptFourDigitPin(config.pinEncrypted) : null,
      updatedBy: config.updatedBy,
      updatedAt: config.updatedAt,
    });
  } catch (err) {
    console.error("GET /api/public/settings failed:", err);
    return NextResponse.json(
      { error: "Failed to load public access settings" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;

  const email = session?.user?.email ?? "";
  if (!isPublicCodeOwner(email)) {
    return NextResponse.json(
      {
        error: `Only ${getPublicCodeOwnerEmail()} can set or disable the public unlock code.`,
      },
      { status: 403 },
    );
  }

  try {
    const body = (await request.json()) as {
      action?: unknown;
      pin?: unknown;
    };

    if (body?.action === "disable") {
      const config = await disablePublicAccess(email);
      return NextResponse.json({
        ownerEmail: getPublicCodeOwnerEmail(),
        isOwner: true,
        enabled: config.enabled,
        pin: null,
        updatedBy: config.updatedBy,
        updatedAt: config.updatedAt,
      });
    }

    const pin = typeof body?.pin === "string" ? body.pin.trim() : "";
    if (!isValidFourDigitPin(pin)) {
      return NextResponse.json(
        { error: "Enter a valid 4-digit numeric code (0000–9999)." },
        { status: 400 },
      );
    }

    const config = await setPublicAccessPin(pin, email);
    return NextResponse.json({
      ownerEmail: getPublicCodeOwnerEmail(),
      isOwner: true,
      enabled: config.enabled,
      pin,
      updatedBy: config.updatedBy,
      updatedAt: config.updatedAt,
    });
  } catch (err) {
    console.error("POST /api/public/settings failed:", err);
    return NextResponse.json(
      { error: "Failed to update public access code" },
      { status: 500 },
    );
  }
}
