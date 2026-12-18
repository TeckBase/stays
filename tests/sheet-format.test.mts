import assert from "node:assert/strict";
import test from "node:test";
import {
  emptyBookingInput,
  enrichBooking,
  makeUtcDate,
} from "../src/lib/booking-format.ts";
import {
  exportBookingsToSheet,
  parseSheetBookings,
} from "../src/lib/sheet-format.ts";

test("Parses TSV pasted from Google Sheets with header row", () => {
  const today = makeUtcDate(2026, 12, 17)!;
  const tsv = [
    "Guest Name\tProperty Name\tCity\tCheck-in Date\tCheck-out Date\tRate\tNo. of Rooms\tMeal Plan\tAdults\tTotal Pax",
    "Rahul Sharma\tUdaan Woodberry\tGangtok\t18 Dec 2026\t21 Dec 2026\t₹4,500\t1 Double, 1 Triple\tMAP\t5\t5",
    "Anita Rai\tSummit Norling\tGangtok\t19 Dec 2026\t20 Dec 2026\t₹3,200\t1 Double\tCP\t2\t2 Adults",
  ].join("\n");

  const result = parseSheetBookings(tsv, today);
  assert.equal(result.delimiter, "\t");
  assert.equal(result.hasHeader, true);
  assert.equal(result.bookings.length, 2);

  assert.equal(result.bookings[0].guestName, "Rahul Sharma");
  assert.equal(result.bookings[0].propertyName, "Udaan Woodberry");
  assert.equal(result.bookings[0].rate, "₹4,500");
  assert.equal(result.bookings[0].roomRequirement, "1 Double, 1 Triple");
  assert.equal(result.bookings[0].totalAdults, "5");
  assert.equal(result.bookings[0].totalPax, "5");
  assert.equal(result.bookings[0].totalNights, "3");

  assert.equal(result.bookings[1].totalPax, "2");
  assert.equal(result.bookings[1].totalNights, "1");
});

test("Parses CSV without header row and preserves quoted commas", () => {
  const today = makeUtcDate(2026, 12, 17)!;
  const csv = [
    'Raj Kumar,Mandarava,Gangtok,18 Dec 2026,19 Dec 2026,"₹4,000","1 Double, 1 Triple",MAP,5,5',
    'Kiran Subba,Mount View,Pelling,20 Dec 2026,22 Dec 2026,"₹3,500",1 Double,CP,2,2',
  ].join("\n");

  const result = parseSheetBookings(csv, today);
  assert.equal(result.delimiter, ",");
  assert.equal(result.hasHeader, false);
  assert.equal(result.bookings.length, 2);
  assert.equal(result.bookings[0].roomRequirement, "1 Double, 1 Triple");
  assert.equal(result.bookings[0].rate, "₹4,000");
  assert.equal(result.bookings[1].totalNights, "2");
});

test("Exports CSV and TSV and round-trips cleanly", () => {
  const today = makeUtcDate(2026, 12, 17)!;
  const b1 = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "1",
      guestName: "Rahul Sharma",
      propertyName: "Udaan Woodberry",
      city: "Gangtok",
      checkInDate: "18 Dec 2026",
      checkOutDate: "21 Dec 2026",
      rate: "₹4,500",
      roomRequirement: "1 Double, 1 Triple",
      mealPlan: "MAP",
      totalAdults: "5",
      totalChildren: "2",
      totalPax: "7",
      totalNights: "3",
      status: "confirmed",
      advanceRequired: true,
      advanceAmount: "₹5,000",
      advancePaid: true,
      notes: "Confirmed with GM",
      createdAt: "2026-12-17T00:00:00Z",
      updatedAt: "2026-12-17T00:00:00Z",
    },
    today,
  );

  const csv = exportBookingsToSheet([b1], {
    format: "csv",
    includeExtraColumns: false,
  });
  assert.ok(csv.startsWith("\uFEFFGuest Name,Property Name,City,"));
  const reParsedCsv = parseSheetBookings(csv, today);
  assert.equal(reParsedCsv.bookings.length, 1);
  assert.equal(reParsedCsv.bookings[0].roomRequirement, "1 Double, 1 Triple");
  assert.equal(reParsedCsv.bookings[0].rate, "₹4,500.00");

  const tsvExtra = exportBookingsToSheet([b1], {
    format: "tsv",
    includeExtraColumns: true,
  });
  const reParsedTsv = parseSheetBookings(tsvExtra, today);
  assert.equal(reParsedTsv.bookings[0].totalChildren, "2");
  assert.equal(reParsedTsv.bookings[0].status, "confirmed");
  assert.equal(reParsedTsv.bookings[0].advanceRequired, true);
  assert.equal(reParsedTsv.bookings[0].advancePaid, true);
  assert.equal(reParsedTsv.bookings[0].notes, "Confirmed with GM");
});
