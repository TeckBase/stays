import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/server";
import { listBookingsAndHotels, removeSavedHotel } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;
  try {
    const { savedHotels } = await listBookingsAndHotels();
    return NextResponse.json({ savedHotels });
  } catch (err) {
    console.error("GET /api/hotels failed:", err);
    return NextResponse.json(
      { error: "Failed to load saved hotels" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;
  try {
    const url = new URL(request.url);
    let propertyName = url.searchParams.get("propertyName") ?? "";
    if (!propertyName) {
      try {
        const body = (await request.json()) as { propertyName?: string };
        propertyName = body?.propertyName ?? "";
      } catch {
        // ignore missing body
      }
    }
    if (!propertyName.trim()) {
      return NextResponse.json(
        { error: "propertyName is required" },
        { status: 400 },
      );
    }
    await removeSavedHotel(propertyName);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/hotels failed:", err);
    return NextResponse.json(
      { error: "Failed to remove saved hotel" },
      { status: 500 },
    );
  }
}
