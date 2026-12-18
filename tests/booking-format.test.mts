import assert from "node:assert/strict";
import test from "node:test";
import {
  checkSameHotelBooking,
  computeCounts,
  computeNights,
  countActiveFilters,
  defaultBookingFilters,
  emptyBookingInput,
  enrichBooking,
  formatDisplayDate,
  formatRateCurrency,
  formatTomorrowLabel,
  formatWhatsAppQuery,
  isParsedBookingEmpty,
  isPastBooking,
  localTodayUtc,
  makeUtcDate,
  matchesAdvancedFilters,
  matchesFilter,
  matchesGuestName,
  matchesSearch,
  mergeBookingInputs,
  mergeTwoBookings,
  normalizeHotelKey,
  normalizeStatus,
  parseFlexibleDate,
  parseWhatsAppQuery,
  sortBookings,
  tomorrowRole,
} from "../src/lib/booking-format.ts";

test("WhatsApp query round-trip formatting and parsing", () => {
  const today = makeUtcDate(2026, 12, 17)!;
  const query = [
    "Guest Name: Rahul Sharma",
    "Property Name: Udaan Woodberry",
    "City: Gangtok",
    "Meal Plan: MAP",
    "Total Pax: 5 Adults",
    "Total Adults: 5",
    "Total Nights: 3 Nights",
    "Room Requirement: 1 Double, 1 Triple",
    "Room Type: Deluxe",
    "Check-in Date: 18 Dec 2026",
    "Check-out Date: 21 Dec 2026",
    "",
    "Re Check-in Date: 23 Dec 2026",
    "Re Check-out Date: 24 Dec 2026",
  ].join("\n");

  const parsed = parseWhatsAppQuery(query, today);
  assert.equal(parsed.guestName, "Rahul Sharma");
  assert.equal(parsed.propertyName, "Udaan Woodberry");
  assert.equal(parsed.city, "Gangtok");
  assert.equal(parsed.mealPlan, "MAP");
  assert.equal(parsed.totalPax, "5");
  assert.equal(parsed.totalAdults, "5");
  assert.equal(parsed.totalNights, "3");
  assert.equal(parsed.roomRequirement, "1 Double, 1 Triple");
  assert.equal(parsed.roomType, "Deluxe");
  assert.equal(formatWhatsAppQuery(parsed), query);
  assert.equal(tomorrowRole(parsed, today), "checkin");
  assert.equal(isParsedBookingEmpty(parsed), false);
});

test("Empty or unrecognized WhatsApp query is detected", () => {
  const parsed = parseWhatsAppQuery("hello there");
  assert.equal(isParsedBookingEmpty(parsed), true);
});

test("Flexible date parsing handles formats, ordinals, and year rollover", () => {
  const today = makeUtcDate(2026, 12, 17)!;
  assert.equal(formatDisplayDate(today), "17 Dec 2026");
  assert.equal(formatTomorrowLabel(today), "18 Dec 2026");

  assert.equal(
    parseFlexibleDate("18/12/2026", today)?.toISOString().slice(0, 10),
    "2026-12-18",
  );
  assert.equal(
    parseFlexibleDate("2026-12-18", today)?.toISOString().slice(0, 10),
    "2026-12-18",
  );
  assert.equal(
    parseFlexibleDate("18th Dec 2026", today)?.toISOString().slice(0, 10),
    "2026-12-18",
  );
  assert.equal(
    parseFlexibleDate("15-Dec-26", today)?.toISOString().slice(0, 10),
    "2026-12-15",
  );
  assert.equal(
    parseFlexibleDate("15/12/26", today)?.toISOString().slice(0, 10),
    "2026-12-15",
  );
  assert.equal(
    parseFlexibleDate("tomorrow", today)?.toISOString().slice(0, 10),
    "2026-12-18",
  );
  assert.equal(
    parseFlexibleDate("5 Jan", today)?.toISOString().slice(0, 10),
    "2027-01-05",
  );
  assert.equal(parseFlexibleDate("31 Feb 2026", today), null);
  assert.equal(computeNights("18 Dec 2026", "21 Dec 2026", today), 3);
});

test("Status filters, tomorrow check-ins, search, and counts", () => {
  const today = makeUtcDate(2026, 12, 17)!;

  const b1 = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "1",
      guestName: "Anita Rai",
      propertyName: "Summit Norling",
      city: "Gangtok",
      checkInDate: "18/12/2026",
      checkOutDate: "20/12/2026",
      status: normalizeStatus("pending"),
      createdAt: "2026-12-17T00:00:00Z",
      updatedAt: "2026-12-17T00:00:00Z",
    },
    today,
  );
  const b2 = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "2",
      guestName: "Bikram Gurung",
      propertyName: "Mount View",
      city: "Pelling",
      checkInDate: "2026-12-16",
      checkOutDate: "2026-12-18",
      status: normalizeStatus("Confirmation Pending"),
      createdAt: "2026-12-17T00:00:00Z",
      updatedAt: "2026-12-17T00:00:00Z",
    },
    today,
  );
  const b3 = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "3",
      guestName: "Choden Lepcha",
      propertyName: "Elgin Nor-Khill",
      city: "Gangtok",
      checkInDate: "25 Dec 2026",
      checkOutDate: "27 Dec 2026",
      status: normalizeStatus("unavailable"),
      createdAt: "2026-12-17T00:00:00Z",
      updatedAt: "2026-12-17T00:00:00Z",
    },
    today,
  );

  assert.equal(b1.tomorrowRole, "checkin");
  assert.equal(b2.tomorrowRole, "checkout");
  assert.equal(b3.tomorrowRole, "");
  assert.equal(b3.status, "room_not_available");
  assert.equal(normalizeStatus("Not Sent to Vendor"), "pending");
  assert.equal(normalizeStatus("Not Sent"), "pending");

  const b4 = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "4",
      guestName: "Deepak Thapa",
      propertyName: "Yashshree",
      city: "Lachung",
      checkInDate: "16 Dec 2026",
      checkOutDate: "18 Dec 2026",
      reCheckInDate: "18 Dec 2026",
      reCheckOutDate: "20 Dec 2026",
      status: normalizeStatus("confirmed"),
      createdAt: "2026-12-17T00:00:00Z",
      updatedAt: "2026-12-17T00:00:00Z",
    },
    today,
  );
  assert.equal(b4.tomorrowRole, "both");

  const counts = computeCounts([b1, b2, b3, b4]);
  assert.deepEqual(counts, {
    all: 4,
    pending: 1,
    confirmation_pending: 1,
    room_not_available: 1,
    confirmed: 1,
    cancelled: 0,
    tomorrow_checkin: 2,
    tomorrow_checkout: 2,
    archive: 0,
  });

  assert.equal(matchesFilter(b1, "tomorrow_checkin"), true);
  assert.equal(matchesFilter(b1, "tomorrow_checkout"), false);
  assert.equal(matchesFilter(b2, "tomorrow_checkin"), false);
  assert.equal(matchesFilter(b2, "tomorrow_checkout"), true);
  assert.equal(matchesFilter(b4, "tomorrow_checkin"), true);
  assert.equal(matchesFilter(b4, "tomorrow_checkout"), true);
  assert.equal(matchesFilter(b3, "tomorrow_checkin"), false);
  assert.equal(matchesFilter(b2, "confirmation_pending"), true);
  assert.equal(matchesSearch(b2, "pelling"), true);
  assert.equal(matchesSearch(b2, "lachung"), false);
});

test("Advanced filters (city, advance, meal, date range) and sorting", () => {
  const today = makeUtcDate(2026, 12, 17)!;

  const b1 = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "1",
      guestName: "Zoya Khan",
      propertyName: "Udaan Woodberry",
      city: "Gangtok",
      mealPlan: "MAP",
      checkInDate: "18 Dec 2026",
      checkOutDate: "21 Dec 2026",
      advanceRequired: true,
      advancePaid: false,
      createdAt: "2026-12-17T00:00:00Z",
      updatedAt: "2026-12-17T00:00:00Z",
    },
    today,
  );
  const b2 = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "2",
      guestName: "Amit Roy",
      propertyName: "Mount View",
      city: "Pelling",
      mealPlan: "CP",
      checkInDate: "29 Dec 2026",
      checkOutDate: "31 Dec 2026",
      advanceRequired: true,
      advancePaid: true,
      createdAt: "2026-12-17T00:00:00Z",
      updatedAt: "2026-12-17T00:00:00Z",
    },
    today,
  );

  const base = defaultBookingFilters();
  assert.equal(countActiveFilters(base), 0);

  const gangtokAdvPending = {
    ...base,
    city: "gangtok",
    advance: "pending" as const,
    mealPlan: "MAP",
    dateRange: "next_7_days" as const,
  };
  assert.equal(countActiveFilters(gangtokAdvPending), 4);
  assert.equal(matchesAdvancedFilters(b1, gangtokAdvPending, today), true);
  assert.equal(matchesAdvancedFilters(b2, gangtokAdvPending, today), false);

  const customRange = {
    ...base,
    dateRange: "custom" as const,
    dateFrom: "2026-12-25",
    dateTo: "2026-12-31",
  };
  assert.equal(matchesAdvancedFilters(b1, customRange, today), false);
  assert.equal(matchesAdvancedFilters(b2, customRange, today), true);

  assert.deepEqual(
    sortBookings([b1, b2], "guest_asc", today).map((b) => b.id),
    ["2", "1"],
  );
  assert.deepEqual(
    sortBookings([b2, b1], "checkin_asc", today).map((b) => b.id),
    ["1", "2"],
  );
  assert.deepEqual(
    sortBookings([b1, b2], "checkin_desc", today).map((b) => b.id),
    ["2", "1"],
  );
});

test("Merges same guest & hotel stays into Re Check-in Date chronologically", () => {
  const today = makeUtcDate(2026, 12, 17)!;

  // Listed out of order (23 Dec first, 18 Dec second) + a different hotel stay
  const laterStay = {
    ...emptyBookingInput(),
    guestName: "Rahul Sharma",
    propertyName: "Udaan Woodberry",
    city: "Gangtok",
    checkInDate: "23 Dec 2026",
    checkOutDate: "24 Dec 2026",
    rate: "₹4,500",
    mealPlan: "MAP",
    totalAdults: "5",
    totalPax: "5",
  };
  const earlierStay = {
    ...emptyBookingInput(),
    guestName: "  rahul  sharma ",
    propertyName: "udaan woodberry",
    city: "Gangtok",
    checkInDate: "18 Dec 2026",
    checkOutDate: "21 Dec 2026",
    roomRequirement: "1 Double, 1 Triple",
    roomType: "Deluxe",
  };
  const otherHotel = {
    ...emptyBookingInput(),
    guestName: "Rahul Sharma",
    propertyName: "Summit Norling",
    city: "Gangtok",
    checkInDate: "21 Dec 2026",
    checkOutDate: "23 Dec 2026",
  };

  const { bookings, mergedCount } = mergeBookingInputs(
    [laterStay, otherHotel, earlierStay],
    today,
  );
  assert.equal(mergedCount, 1);
  assert.equal(bookings.length, 2);

  const udaan = bookings[0];
  assert.equal(udaan.checkInDate, "18 Dec 2026");
  assert.equal(udaan.checkOutDate, "21 Dec 2026");
  assert.equal(udaan.reCheckInDate, "23 Dec 2026");
  assert.equal(udaan.reCheckOutDate, "24 Dec 2026");
  assert.equal(udaan.totalNights, "4");
  assert.equal(udaan.roomRequirement, "1 Double, 1 Triple");
  assert.equal(udaan.rate, "₹4,500");

  // A 3rd distinct stay at the same hotel does not overwrite Re Check-in
  const thirdStay = {
    ...emptyBookingInput(),
    guestName: "Rahul Sharma",
    propertyName: "Udaan Woodberry",
    city: "Gangtok",
    checkInDate: "28 Dec 2026",
    checkOutDate: "29 Dec 2026",
  };
  assert.equal(mergeTwoBookings(udaan, thirdStay, today), null);
});

test("Blocks overlapping double bookings in same hotel while allowing checkout-to-checkin", () => {
  const today = makeUtcDate(2026, 12, 17)!;
  const existing = {
    ...emptyBookingInput(),
    id: "b1",
    guestName: "Rahul Sharma",
    propertyName: "Udaan Woodberry",
    city: "Gangtok",
    checkInDate: "18 Dec 2026",
    checkOutDate: "21 Dec 2026",
  };

  // Overlapping dates (19 Dec - 22 Dec) -> double booking blocked
  const overlapping = {
    ...emptyBookingInput(),
    guestName: "Rahul Sharma",
    propertyName: "Udaan  Woodberry",
    city: "Gangtok",
    checkInDate: "19 Dec 2026",
    checkOutDate: "22 Dec 2026",
  };
  assert.equal(
    checkSameHotelBooking(overlapping, [existing], undefined, today).kind,
    "double_booking",
  );
  assert.equal(mergeTwoBookings(existing, overlapping, today), null);

  // Same-day checkout (21 Dec) -> re-check-in (21 Dec - 23 Dec) -> allowed to merge
  const sameDayReturn = {
    ...emptyBookingInput(),
    guestName: "Rahul Sharma",
    propertyName: "Udaan Woodberry",
    city: "Gangtok",
    checkInDate: "21 Dec 2026",
    checkOutDate: "23 Dec 2026",
  };
  assert.equal(
    checkSameHotelBooking(sameDayReturn, [existing], undefined, today).kind,
    "merge_recheckin",
  );

  // Bulk batch with duplicate overlapping row skips the duplicate
  const batch = mergeBookingInputs([existing, overlapping], today);
  assert.equal(batch.bookings.length, 1);
  assert.equal(batch.skippedDuplicates, 1);
  assert.equal(normalizeHotelKey("  Udaan   Woodberry "), "udaan woodberry");
});

test("Automatically hides past bookings in Archive based on latest stay date", () => {
  const today = makeUtcDate(2026, 12, 17)!;

  const pastBooking = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "past",
      guestName: "Old Guest",
      propertyName: "Mount View",
      checkInDate: "10 Dec 2026",
      checkOutDate: "16 Dec 2026",
      status: "confirmed",
      createdAt: "2026-12-10T00:00:00Z",
      updatedAt: "2026-12-10T00:00:00Z",
    },
    today,
  );

  // Checkout today (17 Dec) is still active today
  const checkingOutToday = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "today",
      guestName: "Today Guest",
      propertyName: "Udaan Woodberry",
      checkInDate: "15 Dec 2026",
      checkOutDate: "17 Dec 2026",
      status: "confirmed",
      createdAt: "2026-12-15T00:00:00Z",
      updatedAt: "2026-12-15T00:00:00Z",
    },
    today,
  );

  // First stay ended Dec 16, but Re Check-out is Dec 24 -> still active!
  const activeWithFutureReCheckIn = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "future-re",
      guestName: "Return Guest",
      propertyName: "Udaan Woodberry",
      checkInDate: "14 Dec 2026",
      checkOutDate: "16 Dec 2026",
      reCheckInDate: "22 Dec 2026",
      reCheckOutDate: "24 Dec 2026",
      status: "pending",
      createdAt: "2026-12-14T00:00:00Z",
      updatedAt: "2026-12-14T00:00:00Z",
    },
    today,
  );

  assert.equal(pastBooking.isArchived, true);
  assert.equal(checkingOutToday.isArchived, false);
  assert.equal(activeWithFutureReCheckIn.isArchived, false);
  assert.equal(isPastBooking(emptyBookingInput(), today), false);

  assert.equal(matchesFilter(pastBooking, "all"), false);
  assert.equal(matchesFilter(pastBooking, "confirmed"), false);
  assert.equal(matchesFilter(pastBooking, "archive"), true);
  assert.equal(matchesFilter(checkingOutToday, "archive"), false);

  const counts = computeCounts([
    pastBooking,
    checkingOutToday,
    activeWithFutureReCheckIn,
  ]);
  assert.equal(counts.all, 2);
  assert.equal(counts.confirmed, 1);
  assert.equal(counts.pending, 1);
  assert.equal(counts.archive, 1);
});

test("Parses and formats Total Children in WhatsApp queries", () => {
  const today = makeUtcDate(2026, 12, 17)!;
  const query = [
    "Guest Name: Meera Devi",
    "Property Name: Udaan Woodberry",
    "City: Gangtok",
    "Meal Plan: MAP",
    "Total Pax: 6 Adults",
    "Total Adults: 4",
    "Total Children: 2",
    "Total Nights: 2 Nights",
    "Room Requirement: 2 Double",
    "Room Type: Deluxe",
    "Check-in Date: 18 Dec 2026",
    "Check-out Date: 20 Dec 2026",
    "",
    "Re Check-in Date: ",
    "Re Check-out Date: ",
  ].join("\n");

  const parsed = parseWhatsAppQuery(query, today);
  assert.equal(parsed.totalAdults, "4");
  assert.equal(parsed.totalChildren, "2");
  assert.equal(formatWhatsAppQuery(parsed), query);
});

test("Formats rates in INR with decimals and normalizes cancelled status", () => {
  assert.equal(formatRateCurrency("900"), "₹900.00");
  assert.equal(formatRateCurrency("4500 / night"), "₹4,500.00 / night");
  assert.equal(formatRateCurrency("₹900.00"), "₹900.00");
  assert.equal(formatRateCurrency(""), "");
  assert.equal(normalizeStatus("Cancelled"), "cancelled");
  assert.equal(normalizeStatus("canceled"), "cancelled");
});

test("Computes local calendar date in Asia/Kolkata regardless of server UTC offset", () => {
  const istNextDay = localTodayUtc(
    new Date("2026-12-17T20:00:00Z"),
    "Asia/Kolkata",
  );
  assert.equal(istNextDay.toISOString().slice(0, 10), "2026-12-18");
});

test("Public guest-name search matches full first name only", () => {
  const today = makeUtcDate(2026, 12, 17)!;
  const booking = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "1",
      guestName: "Rahul Sharma",
      propertyName: "Udaan Woodberry",
      city: "Gangtok",
      notes: "VIP arrival",
      checkInDate: "18 Dec 2026",
      checkOutDate: "20 Dec 2026",
      createdAt: "2026-12-17T00:00:00Z",
      updatedAt: "2026-12-17T00:00:00Z",
    },
    today,
  );
  const mrBooking = enrichBooking(
    {
      ...emptyBookingInput(),
      id: "2",
      guestName: "Mr. Anita Rai",
      checkInDate: "18 Dec 2026",
      checkOutDate: "20 Dec 2026",
      createdAt: "2026-12-17T00:00:00Z",
      updatedAt: "2026-12-17T00:00:00Z",
    },
    today,
  );

  assert.equal(matchesGuestName(booking, "r"), false);
  assert.equal(matchesGuestName(booking, "rahu"), false);
  assert.equal(matchesGuestName(booking, "rahul"), true);
  assert.equal(matchesGuestName(booking, "Rahul Sharma"), true);
  assert.equal(matchesGuestName(booking, "sharma"), false);
  assert.equal(matchesGuestName(booking, "gangtok"), false);
  assert.equal(matchesGuestName(booking, "udaan"), false);
  assert.equal(matchesGuestName(booking, "vip"), false);
  assert.equal(matchesGuestName(booking, "   "), false);

  assert.equal(matchesGuestName(mrBooking, "ani"), false);
  assert.equal(matchesGuestName(mrBooking, "anita"), true);
});
