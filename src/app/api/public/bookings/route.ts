import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { matchesGuestName, sortBookings } from "@/lib/booking-format";
import { getPublicAccessConfig, listBookingsAndHotels } from "@/lib/db";
import {
  PUBLIC_ACCESS_COOKIE,
  verifyPublicUnlockToken,
} from "@/lib/public-access";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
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

    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (!query) {
      return NextResponse.json({ bookings: [] });
    }

    const payload = await listBookingsAndHotels();
    const bookings = sortBookings(
      payload.bookings.filter((b) => matchesGuestName(b, query)),
      "checkin_asc",
    );
    return NextResponse.json({ bookings });
  } catch (err) {
    console.error("GET /api/public/bookings failed:", err);
    return NextResponse.json(
      { error: "Failed to search bookings" },
      { status: 500 },
    );
  }
}
