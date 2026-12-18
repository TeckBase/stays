import { NextResponse } from "next/server";
import { checkDbHealth } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await checkDbHealth();
    return NextResponse.json({ ok: true, db: "connected" });
  } catch (err) {
    console.error("Healthcheck failed:", err);
    return NextResponse.json(
      { ok: false, error: "Database unavailable" },
      { status: 503 },
    );
  }
}
