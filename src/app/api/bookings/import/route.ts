import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/server";
import {
  isParsedBookingEmpty,
  parseWhatsAppQuery,
} from "@/lib/booking-format";
import {
  DoubleBookingError,
  bulkCreateBookings,
  createBooking,
  importLegacyStaysJson,
} from "@/lib/db";
import { parseSheetBookings } from "@/lib/sheet-format";
import type { BookingInput } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { errorResponse } = await requireApiSession();
  if (errorResponse) return errorResponse;
  try {
    const body = (await request.json()) as {
      text?: unknown;
      sheetText?: unknown;
      rows?: unknown;
      mergeReCheckIn?: unknown;
      staysJson?: unknown;
    };

    const mergeReCheckIn = body?.mergeReCheckIn !== false;

    if (body && body.staysJson && typeof body.staysJson === "object") {
      const result = await importLegacyStaysJson(
        body.staysJson as {
          bookings?: Array<Record<string, unknown>>;
          hotels?: Array<Record<string, unknown>>;
        },
      );
      return NextResponse.json(result, { status: 201 });
    }

    if (typeof body?.sheetText === "string") {
      const parsed = parseSheetBookings(body.sheetText);
      if (parsed.bookings.length === 0) {
        return NextResponse.json(
          {
            error: "No booking rows found in pasted sheet data",
            code: "sheet_empty",
          },
          { status: 400 },
        );
      }
      const result = await bulkCreateBookings(parsed.bookings, {
        mergeReCheckIn,
      });
      return NextResponse.json(
        {
          bookings: result.bookings,
          savedHotels: result.savedHotels,
          importedCount: result.bookings.length,
          mergedCount: result.mergedCount,
          skippedDuplicates: result.skippedDuplicates,
        },
        { status: 201 },
      );
    }

    if (Array.isArray(body?.rows)) {
      if (body.rows.length === 0) {
        return NextResponse.json(
          { error: "No booking rows provided", code: "sheet_empty" },
          { status: 400 },
        );
      }
      const result = await bulkCreateBookings(
        body.rows as Array<Partial<BookingInput>>,
        { mergeReCheckIn },
      );
      return NextResponse.json(
        {
          bookings: result.bookings,
          savedHotels: result.savedHotels,
          importedCount: result.bookings.length,
          mergedCount: result.mergedCount,
          skippedDuplicates: result.skippedDuplicates,
        },
        { status: 201 },
      );
    }

    const text = typeof body?.text === "string" ? body.text : "";
    const parsed = parseWhatsAppQuery(text);
    if (isParsedBookingEmpty(parsed)) {
      return NextResponse.json(
        { error: "Could not read fields from pasted text", code: "import_empty" },
        { status: 400 },
      );
    }

    const result = await createBooking(parsed, { mergeReCheckIn });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof DoubleBookingError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 409 },
      );
    }
    console.error("POST /api/bookings/import failed:", err);
    return NextResponse.json(
      { error: "Failed to import booking" },
      { status: 500 },
    );
  }
}
