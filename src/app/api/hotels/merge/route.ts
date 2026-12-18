import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/server";
import { mergeSavedHotels } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;
  try {
    const body = (await request.json()) as {
      sourceNames?: unknown;
      targetName?: unknown;
    };

    const sourceNames = Array.isArray(body?.sourceNames)
      ? body.sourceNames.filter((s): s is string => typeof s === "string")
      : [];
    const targetName =
      typeof body?.targetName === "string" ? body.targetName.trim() : "";

    if (!targetName || sourceNames.length === 0) {
      return NextResponse.json(
        { error: "Select hotels to merge and a target hotel name" },
        { status: 400 },
      );
    }

    const result = await mergeSavedHotels(sourceNames, targetName);
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/hotels/merge failed:", err);
    return NextResponse.json(
      { error: "Failed to merge hotels" },
      { status: 500 },
    );
  }
}
