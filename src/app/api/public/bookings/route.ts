import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getPublicAccessConfig, listBookingsAndHotels } from "@/lib/db";
import {
  PUBLIC_ACCESS_COOKIE,
  verifyPublicUnlockToken,
} from "@/lib/public-access";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const config = await getPublicAccessConfig();
    if (!config.enabled || !config.pinVersion) {
      return NextResponse.json(
        { error: "Public access is disabled" },
        { status: 401 },
      );
    }

    const cookieStore = await cookies();
    const token = cookieStore.get(PUBLIC_ACCESS_COOKIE)?.value;
    if (!verifyPublicUnlockToken(token, config.pinVersion)) {
      return NextResponse.json(
        { error: "Unlock code required" },
        { status: 401 },
      );
    }

    const payload = await listBookingsAndHotels();
    return NextResponse.json({
      bookings: payload.bookings,
      tomorrowLabel: payload.tomorrowLabel,
    });
  } catch (err) {
    console.error("GET /api/public/bookings failed:", err);
    return NextResponse.json(
      { error: "Failed to load bookings" },
      { status: 500 },
    );
  }
}
