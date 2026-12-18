import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/server";
import { mergeExistingReCheckIns } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;
  try {
    const result = await mergeExistingReCheckIns();
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/bookings/merge failed:", err);
    return NextResponse.json(
      { error: "Failed to merge re-check-in bookings" },
      { status: 500 },
    );
  }
}
