import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/server";
import {
  DoubleBookingError,
  createBooking,
  listBookingsAndHotels,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;
  try {
    const payload = await listBookingsAndHotels();
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/bookings failed:", err);
    return NextResponse.json(
      { error: "Failed to load bookings" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;
  try {
    const body = await request.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 },
      );
    }
    const result = await createBooking(body);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof DoubleBookingError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 409 },
      );
    }
    console.error("POST /api/bookings failed:", err);
    return NextResponse.json(
      { error: "Failed to save booking" },
      { status: 500 },
    );
  }
}
