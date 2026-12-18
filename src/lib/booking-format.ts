import type {
  Booking,
  BookingCounts,
  BookingFilters,
  BookingInput,
  BookingStatus,
  FilterKey,
  TomorrowRole,
} from "./types";

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function isDigitsOnly(value: string): boolean {
  return /^\d+$/.test(value.trim());
}

function formatWithUnit(value: string, unit: string): string {
  const trimmed = value.trim();
  if (!trimmed) return ` ${unit}`;
  if (isDigitsOnly(trimmed)) return `${trimmed} ${unit}`;
  return trimmed;
}

function stripTrailingUnit(value: string, unitPattern: RegExp): string {
  const trimmed = value.trim();
  if (/^(adults|nights)$/i.test(trimmed)) return "";
  const match = trimmed.match(unitPattern);
  if (match && match[1]) return match[1];
  return trimmed;
}

function normalizeKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeStatus(status: string | undefined | null): BookingStatus {
  const key = normalizeKey(status ?? "");
  if (key === "confirmation pending" || key === "confirmation_pending") {
    return "confirmation_pending";
  }
  if (
    key === "room not available" ||
    key === "room_not_available" ||
    key === "not available" ||
    key === "unavailable"
  ) {
    return "room_not_available";
  }
  if (key === "confirmed") {
    return "confirmed";
  }
  if (key === "cancelled" || key === "canceled") {
    return "cancelled";
  }
  if (
    key === "not sent" ||
    key === "not sent to vendor" ||
    key === "unsent" ||
    key === "query not sent" ||
    key === "pending"
  ) {
    return "pending";
  }
  return "pending";
}

export function formatRateCurrency(raw: string | undefined | null): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";

  const match = trimmed.match(
    /^(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)(.*)$/i,
  );
  if (!match) return trimmed;

  const numeric = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(numeric)) return trimmed;

  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric);

  const suffix = match[2] ?? "";
  return `₹${formatted}${suffix}`;
}

export function emptyBookingInput(): BookingInput {
  return {
    guestName: "",
    propertyName: "",
    city: "",
    mealPlan: "",
    totalPax: "",
    totalAdults: "",
    totalChildren: "",
    totalNights: "",
    roomRequirement: "",
    roomType: "",
    checkInDate: "",
    checkOutDate: "",
    reCheckInDate: "",
    reCheckOutDate: "",
    status: "pending",
    rate: "",
    advanceRequired: false,
    advanceAmount: "",
    advancePaid: false,
    notes: "",
  };
}

export function normalizeBookingInput(
  raw: Partial<BookingInput> | Record<string, unknown>,
): BookingInput {
  const obj = raw as Record<string, unknown>;
  const str = (key: string) =>
    typeof obj[key] === "string" ? (obj[key] as string).trim() : "";
  const bool = (key: string) => Boolean(obj[key]);

  const advanceRequired = bool("advanceRequired");
  const advancePaid = advanceRequired && bool("advancePaid");

  return {
    ...(str("id") ? { id: str("id") } : {}),
    guestName: str("guestName"),
    propertyName: str("propertyName"),
    city: str("city"),
    mealPlan: str("mealPlan"),
    totalPax: str("totalPax"),
    totalAdults: str("totalAdults"),
    totalChildren: str("totalChildren"),
    totalNights: str("totalNights"),
    roomRequirement: str("roomRequirement"),
    roomType: str("roomType"),
    checkInDate: str("checkInDate"),
    checkOutDate: str("checkOutDate"),
    reCheckInDate: str("reCheckInDate"),
    reCheckOutDate: str("reCheckOutDate"),
    status: normalizeStatus(str("status")),
    rate: formatRateCurrency(str("rate")),
    advanceRequired,
    advanceAmount: str("advanceAmount"),
    advancePaid,
    notes: str("notes"),
  };
}

export function formatWhatsAppQuery(
  booking: Pick<
    BookingInput,
    | "guestName"
    | "propertyName"
    | "city"
    | "mealPlan"
    | "totalPax"
    | "totalAdults"
    | "totalChildren"
    | "totalNights"
    | "roomRequirement"
    | "roomType"
    | "checkInDate"
    | "checkOutDate"
    | "reCheckInDate"
    | "reCheckOutDate"
  >,
): string {
  const children = booking.totalChildren.trim();
  return [
    `Guest Name: ${booking.guestName.trim()}`,
    `Property Name: ${booking.propertyName.trim()}`,
    `City: ${booking.city.trim()}`,
    `Meal Plan: ${booking.mealPlan.trim()}`,
    `Total Pax: ${formatWithUnit(booking.totalPax, "Adults")}`,
    `Total Adults: ${booking.totalAdults.trim()}`,
    ...(children ? [`Total Children: ${children}`] : []),
    `Total Nights: ${formatWithUnit(booking.totalNights, "Nights")}`,
    `Room Requirement: ${booking.roomRequirement.trim()}`,
    `Room Type: ${booking.roomType.trim()}`,
    `Check-in Date: ${booking.checkInDate.trim()}`,
    `Check-out Date: ${booking.checkOutDate.trim()}`,
    "",
    `Re Check-in Date: ${booking.reCheckInDate.trim()}`,
    `Re Check-out Date: ${booking.reCheckOutDate.trim()}`,
  ].join("\n");
}

export function makeUtcDate(
  year: number,
  month: number,
  day: number,
): Date | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return null;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

export function localTodayUtc(
  now: Date = new Date(),
  timeZone: string = (typeof process !== "undefined" &&
    (process.env?.APP_TIMEZONE || process.env?.NEXT_PUBLIC_APP_TIMEZONE)) ||
    "Asia/Kolkata",
): Date {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const year = Number(parts.find((p) => p.type === "year")?.value);
    const month = Number(parts.find((p) => p.type === "month")?.value);
    const day = Number(parts.find((p) => p.type === "day")?.value);
    if (year && month && day) {
      return new Date(Date.UTC(year, month - 1, day));
    }
  } catch {
    // fallback to host local clock if timezone is invalid
  }
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export function addDaysUtc(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

export function daysBetweenUtc(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function sameUtcDate(a: Date | null, b: Date | null): boolean {
  return Boolean(a && b && a.getTime() === b.getTime());
}

export function formatDisplayDate(date: Date): string {
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const mmm = SHORT_MONTHS[date.getUTCMonth()];
  const yyyy = date.getUTCFullYear();
  return `${dd} ${mmm} ${yyyy}`;
}

export function formatTomorrowLabel(
  referenceToday: Date = localTodayUtc(),
): string {
  return formatDisplayDate(addDaysUtc(referenceToday, 1));
}

function expandTwoDigitYear(yy: number): number {
  return yy <= 69 ? 2000 + yy : 1900 + yy;
}

export function parseFlexibleDate(
  text: string,
  referenceToday: Date = localTodayUtc(),
): Date | null {
  let cleaned = text.trim();
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();
  if (lower === "today") return referenceToday;
  if (lower === "tomorrow") return addDaysUtc(referenceToday, 1);

  cleaned = cleaned
    .replace(/(\d+)(?:st|nd|rd|th)\b/gi, "$1")
    .replace(/\s+/g, " ")
    .trim();

  let match = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (match) {
    return makeUtcDate(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  match = cleaned.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (match) {
    const yrRaw = Number(match[3]);
    const year = match[3].length === 2 ? expandTwoDigitYear(yrRaw) : yrRaw;
    return makeUtcDate(year, Number(match[2]), Number(match[1]));
  }

  match = cleaned.match(/^(\d{1,2})[\s-]+([a-zA-Z]+),?[\s-]+(\d{2,4})$/);
  if (match) {
    const month = MONTHS[match[2].toLowerCase()];
    if (month) {
      const yrRaw = Number(match[3]);
      const year = match[3].length === 2 ? expandTwoDigitYear(yrRaw) : yrRaw;
      return makeUtcDate(year, month, Number(match[1]));
    }
  }

  match = cleaned.match(/^([a-zA-Z]+)\s+(\d{1,2}),?\s+(\d{2,4})$/);
  if (match) {
    const month = MONTHS[match[1].toLowerCase()];
    if (month) {
      const yrRaw = Number(match[3]);
      const year = match[3].length === 2 ? expandTwoDigitYear(yrRaw) : yrRaw;
      return makeUtcDate(year, month, Number(match[2]));
    }
  }

  let yearlessMonth: number | undefined;
  let yearlessDay: number | undefined;

  match = cleaned.match(/^(\d{1,2})[\s-]+([a-zA-Z]+)$/);
  if (match) {
    yearlessDay = Number(match[1]);
    yearlessMonth = MONTHS[match[2].toLowerCase()];
  } else if ((match = cleaned.match(/^([a-zA-Z]+)\s+(\d{1,2})$/))) {
    yearlessMonth = MONTHS[match[1].toLowerCase()];
    yearlessDay = Number(match[2]);
  } else if ((match = cleaned.match(/^(\d{1,2})[-/.](\d{1,2})$/))) {
    yearlessDay = Number(match[1]);
    yearlessMonth = Number(match[2]);
  }

  if (yearlessMonth !== undefined && yearlessDay !== undefined) {
    const refYear = referenceToday.getUTCFullYear();
    const withYear = makeUtcDate(refYear, yearlessMonth, yearlessDay);
    if (!withYear) return null;
    if (daysBetweenUtc(withYear, referenceToday) > 180) {
      return makeUtcDate(refYear + 1, yearlessMonth, yearlessDay);
    }
    return withYear;
  }

  return null;
}

export function computeNights(
  checkIn: string,
  checkOut: string,
  referenceToday: Date = localTodayUtc(),
): number {
  const inDate = parseFlexibleDate(checkIn, referenceToday);
  const outDate = parseFlexibleDate(checkOut, referenceToday);
  if (!inDate || !outDate) return 0;
  const days = daysBetweenUtc(inDate, outDate);
  return days > 0 ? days : 0;
}

export function tomorrowRole(
  booking: Pick<
    BookingInput,
    "checkInDate" | "checkOutDate" | "reCheckInDate" | "reCheckOutDate"
  >,
  referenceToday: Date = localTodayUtc(),
): TomorrowRole {
  const tomorrow = addDaysUtc(referenceToday, 1);
  const checkIn =
    sameUtcDate(
      parseFlexibleDate(booking.checkInDate, referenceToday),
      tomorrow,
    ) ||
    sameUtcDate(
      parseFlexibleDate(booking.reCheckInDate, referenceToday),
      tomorrow,
    );
  const checkOut =
    sameUtcDate(
      parseFlexibleDate(booking.checkOutDate, referenceToday),
      tomorrow,
    ) ||
    sameUtcDate(
      parseFlexibleDate(booking.reCheckOutDate, referenceToday),
      tomorrow,
    );

  if (checkIn && checkOut) return "both";
  if (checkIn) return "checkin";
  if (checkOut) return "checkout";
  return "";
}

export function parseWhatsAppQuery(
  text: string,
  referenceToday: Date = localTodayUtc(),
): BookingInput {
  const b = emptyBookingInput();
  const lines = text.split(/\r?\n/);

  for (const rawLine of lines) {
    let line = rawLine.trim();
    while (
      line.length > 0 &&
      (line.startsWith("-") || line.startsWith("*") || line.startsWith("\u2022"))
    ) {
      line = line.slice(1).trim();
    }

    const colon = line.indexOf(":");
    if (colon <= 0) continue;

    const key = normalizeKey(line.slice(0, colon));
    const value = line.slice(colon + 1).trim();

    if (key === "guest name" || key === "guest") {
      b.guestName = value;
    } else if (
      key === "property name" ||
      key === "property" ||
      key === "hotel name" ||
      key === "hotel"
    ) {
      b.propertyName = value;
    } else if (key === "city" || key === "destination" || key === "location") {
      b.city = value;
    } else if (key === "meal plan" || key === "meal") {
      b.mealPlan = value;
    } else if (key === "total pax" || key === "pax") {
      b.totalPax = stripTrailingUnit(value, /^(\d+)\s+adults?$/i);
    } else if (key === "total adults" || key === "adults") {
      b.totalAdults = value;
    } else if (
      key === "total children" ||
      key === "children" ||
      key === "child" ||
      key === "total child" ||
      key === "kids"
    ) {
      b.totalChildren = value;
    } else if (key === "total nights" || key === "nights") {
      b.totalNights = stripTrailingUnit(value, /^(\d+)\s+nights?$/i);
    } else if (
      key === "room requirement" ||
      key === "room req" ||
      key === "rooms"
    ) {
      b.roomRequirement = value;
    } else if (key === "room type") {
      b.roomType = value;
    } else if (
      key === "check in date" ||
      key === "checkin date" ||
      key === "check in"
    ) {
      b.checkInDate = value;
    } else if (
      key === "check out date" ||
      key === "checkout date" ||
      key === "check out"
    ) {
      b.checkOutDate = value;
    } else if (
      key === "re check in date" ||
      key === "re checkin date" ||
      key === "re check in" ||
      key === "recheckin date"
    ) {
      b.reCheckInDate = value;
    } else if (
      key === "re check out date" ||
      key === "re checkout date" ||
      key === "re check out" ||
      key === "recheckout date"
    ) {
      b.reCheckOutDate = value;
    } else if (key === "rate" || key === "tariff") {
      b.rate = value;
    } else if (
      key === "advance required" ||
      key === "advance payment" ||
      key === "advance payment required"
    ) {
      const v = value.toLowerCase();
      b.advanceRequired =
        v === "yes" || v === "true" || v === "required" || v === "1";
    } else if (key === "advance amount" || key === "advance") {
      b.advanceAmount = value;
      if (value && value.toLowerCase() !== "no") {
        b.advanceRequired = true;
      }
    } else if (key === "status") {
      b.status = normalizeStatus(value);
    } else if (key === "notes" || key === "remarks") {
      b.notes = value;
    }
  }

  if (!b.totalNights) {
    const nights = computeNights(b.checkInDate, b.checkOutDate, referenceToday);
    if (nights > 0) {
      b.totalNights = String(nights);
    }
  }

  return b;
}

export function isParsedBookingEmpty(b: BookingInput): boolean {
  return (
    !b.guestName &&
    !b.propertyName &&
    !b.city &&
    !b.checkInDate &&
    !b.roomType &&
    !b.roomRequirement
  );
}

export function isPastBooking(
  booking: Pick<
    BookingInput,
    "checkInDate" | "checkOutDate" | "reCheckInDate" | "reCheckOutDate"
  >,
  referenceToday: Date = localTodayUtc(),
): boolean {
  const candidates = [
    booking.checkInDate,
    booking.checkOutDate,
    booking.reCheckInDate,
    booking.reCheckOutDate,
  ];
  let latest: Date | null = null;
  for (const raw of candidates) {
    const parsed = parseFlexibleDate(raw, referenceToday);
    if (parsed && (!latest || parsed > latest)) {
      latest = parsed;
    }
  }
  if (!latest) return false;
  return latest < referenceToday;
}

export function enrichBooking(
  booking: Omit<Booking, "formattedQuery" | "tomorrowRole" | "isArchived">,
  referenceToday: Date = localTodayUtc(),
): Booking {
  return {
    ...booking,
    status: normalizeStatus(booking.status),
    rate: formatRateCurrency(booking.rate),
    formattedQuery: formatWhatsAppQuery(booking),
    tomorrowRole: tomorrowRole(booking, referenceToday),
    isArchived: isPastBooking(booking, referenceToday),
  };
}

export function matchesFilter(booking: Booking, filter: FilterKey): boolean {
  if (filter === "archive") return booking.isArchived;
  if (booking.isArchived) return false;
  if (filter === "all") return true;
  if (filter === "tomorrow_checkin") {
    return booking.tomorrowRole === "checkin" || booking.tomorrowRole === "both";
  }
  if (filter === "tomorrow_checkout") {
    return (
      booking.tomorrowRole === "checkout" || booking.tomorrowRole === "both"
    );
  }
  return booking.status === filter;
}

export function matchesSearch(booking: Booking, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (
    booking.guestName.toLowerCase().includes(needle) ||
    booking.propertyName.toLowerCase().includes(needle) ||
    booking.city.toLowerCase().includes(needle) ||
    booking.roomType.toLowerCase().includes(needle) ||
    booking.mealPlan.toLowerCase().includes(needle) ||
    booking.roomRequirement.toLowerCase().includes(needle) ||
    booking.notes.toLowerCase().includes(needle)
  );
}

export function matchesGuestName(booking: Booking, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;

  const cleanedGuest = booking.guestName
    .trim()
    .toLowerCase()
    .replace(/^(?:mr|mrs|ms|miss|dr)\.?\s+/i, "");
  const guestWords = cleanedGuest.split(/\s+/).filter(Boolean);
  if (guestWords.length === 0) return false;

  const firstName = guestWords[0];
  if (tokens[0] !== firstName) return false;

  if (tokens.length === 1) return true;
  const remainingGuest = guestWords.slice(1);
  return tokens
    .slice(1)
    .every((token) => remainingGuest.some((word) => word.startsWith(token)));
}

export function defaultBookingFilters(): BookingFilters {
  return {
    city: "",
    propertyName: "",
    mealPlan: "",
    advance: "all",
    dateRange: "any",
    dateFrom: "",
    dateTo: "",
    sort: "updated_desc",
  };
}

export function countActiveFilters(filters: BookingFilters): number {
  let count = 0;
  if (filters.city) count++;
  if (filters.propertyName) count++;
  if (filters.mealPlan) count++;
  if (filters.advance !== "all") count++;
  if (filters.dateRange !== "any") count++;
  if (filters.sort !== "updated_desc") count++;
  return count;
}

export function matchesAdvancedFilters(
  booking: Booking,
  filters: BookingFilters,
  referenceToday: Date = localTodayUtc(),
): boolean {
  if (
    filters.city &&
    booking.city.trim().toLowerCase() !== filters.city.trim().toLowerCase()
  ) {
    return false;
  }
  if (
    filters.propertyName &&
    booking.propertyName.trim().toLowerCase() !==
      filters.propertyName.trim().toLowerCase()
  ) {
    return false;
  }
  if (
    filters.mealPlan &&
    booking.mealPlan.trim().toLowerCase() !==
      filters.mealPlan.trim().toLowerCase()
  ) {
    return false;
  }
  if (filters.advance === "pending") {
    if (!booking.advanceRequired || booking.advancePaid) return false;
  } else if (filters.advance === "paid") {
    if (!booking.advanceRequired || !booking.advancePaid) return false;
  } else if (filters.advance === "none") {
    if (booking.advanceRequired) return false;
  }

  if (filters.dateRange !== "any") {
    const checkIn =
      parseFlexibleDate(booking.checkInDate, referenceToday) ??
      parseFlexibleDate(booking.reCheckInDate, referenceToday);
    if (!checkIn) return false;

    if (filters.dateRange === "today") {
      if (!sameUtcDate(checkIn, referenceToday)) return false;
    } else if (filters.dateRange === "next_7_days") {
      const end = addDaysUtc(referenceToday, 7);
      if (checkIn < referenceToday || checkIn > end) return false;
    } else if (filters.dateRange === "this_month") {
      if (
        checkIn.getUTCFullYear() !== referenceToday.getUTCFullYear() ||
        checkIn.getUTCMonth() !== referenceToday.getUTCMonth()
      ) {
        return false;
      }
    } else if (filters.dateRange === "custom") {
      const from = filters.dateFrom
        ? parseFlexibleDate(filters.dateFrom, referenceToday)
        : null;
      const to = filters.dateTo
        ? parseFlexibleDate(filters.dateTo, referenceToday)
        : null;
      if (from && checkIn < from) return false;
      if (to && checkIn > to) return false;
    }
  }

  return true;
}

export function sortBookings(
  bookings: Booking[],
  sort: BookingFilters["sort"],
  referenceToday: Date = localTodayUtc(),
): Booking[] {
  if (sort === "updated_desc") return bookings;
  const copy = [...bookings];

  if (sort === "guest_asc") {
    copy.sort((a, b) => {
      const ag = a.guestName.trim().toLowerCase();
      const bg = b.guestName.trim().toLowerCase();
      if (!ag && !bg) return 0;
      if (!ag) return 1;
      if (!bg) return -1;
      return ag.localeCompare(bg);
    });
    return copy;
  }

  copy.sort((a, b) => {
    const ad =
      parseFlexibleDate(a.checkInDate, referenceToday) ??
      parseFlexibleDate(a.reCheckInDate, referenceToday);
    const bd =
      parseFlexibleDate(b.checkInDate, referenceToday) ??
      parseFlexibleDate(b.reCheckInDate, referenceToday);
    if (!ad && !bd) return 0;
    if (!ad) return 1;
    if (!bd) return -1;
    return sort === "checkin_asc"
      ? ad.getTime() - bd.getTime()
      : bd.getTime() - ad.getTime();
  });
  return copy;
}

export function normalizeHotelKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function sameGuestHotelPair(
  a: Pick<BookingInput, "guestName" | "propertyName" | "city">,
  b: Pick<BookingInput, "guestName" | "propertyName" | "city">,
): boolean {
  const ga = normalizeKey(a.guestName);
  const gb = normalizeKey(b.guestName);
  const pa = normalizeKey(a.propertyName);
  const pb = normalizeKey(b.propertyName);
  if (!ga || !gb || !pa || !pb) return false;
  if (ga !== gb || pa !== pb) return false;
  const ca = normalizeKey(a.city);
  const cb = normalizeKey(b.city);
  if (ca && cb && ca !== cb) return false;
  return true;
}

interface DateStay {
  checkInDate: string;
  checkOutDate: string;
  parsedIn: Date | null;
}

function extractStays(
  b: Pick<
    BookingInput,
    "checkInDate" | "checkOutDate" | "reCheckInDate" | "reCheckOutDate"
  >,
  referenceToday: Date,
): DateStay[] {
  const stays: DateStay[] = [];
  if (b.checkInDate.trim() || b.checkOutDate.trim()) {
    stays.push({
      checkInDate: b.checkInDate.trim(),
      checkOutDate: b.checkOutDate.trim(),
      parsedIn: parseFlexibleDate(b.checkInDate, referenceToday),
    });
  }
  if (b.reCheckInDate.trim() || b.reCheckOutDate.trim()) {
    stays.push({
      checkInDate: b.reCheckInDate.trim(),
      checkOutDate: b.reCheckOutDate.trim(),
      parsedIn: parseFlexibleDate(b.reCheckInDate, referenceToday),
    });
  }
  return stays;
}

function staySignature(s: DateStay, referenceToday: Date): string {
  const inKey = s.parsedIn
    ? s.parsedIn.toISOString().slice(0, 10)
    : normalizeKey(s.checkInDate);
  const parsedOut = parseFlexibleDate(s.checkOutDate, referenceToday);
  const outKey = parsedOut
    ? parsedOut.toISOString().slice(0, 10)
    : normalizeKey(s.checkOutDate);
  return `${inKey}|${outKey}`;
}

function staysOverlapOrMatch(
  a: DateStay,
  b: DateStay,
  referenceToday: Date,
): boolean {
  if (a.parsedIn && b.parsedIn) {
    const outA = parseFlexibleDate(a.checkOutDate, referenceToday);
    const outB = parseFlexibleDate(b.checkOutDate, referenceToday);
    const endA = outA && outA > a.parsedIn ? outA : addDaysUtc(a.parsedIn, 1);
    const endB = outB && outB > b.parsedIn ? outB : addDaysUtc(b.parsedIn, 1);
    return a.parsedIn < endB && b.parsedIn < endA;
  }
  const sigA = staySignature(a, referenceToday);
  const sigB = staySignature(b, referenceToday);
  if (sigA === "|" && sigB === "|") return true;
  return sigA === sigB;
}

export type SameHotelCheckResult =
  | { kind: "none" }
  | { kind: "double_booking"; conflictingBookingId?: string; reason: string }
  | { kind: "merge_recheckin"; targetBookingId?: string };

export function checkSameHotelBooking(
  candidate: BookingInput,
  existingBookings: Array<BookingInput & { id?: string }>,
  excludeId?: string,
  referenceToday: Date = localTodayUtc(),
): SameHotelCheckResult {
  const candidateStays = extractStays(candidate, referenceToday);

  for (const existing of existingBookings) {
    if (excludeId && existing.id === excludeId) continue;
    if (!sameGuestHotelPair(candidate, existing)) continue;

    const existingStays = extractStays(existing, referenceToday);

    // If either has no dates, or any stay overlaps/matches an existing stay, block as double booking.
    if (candidateStays.length === 0 || existingStays.length === 0) {
      return {
        kind: "double_booking",
        conflictingBookingId: existing.id,
        reason: `${existing.guestName} already has a booking at ${existing.propertyName}.`,
      };
    }

    for (const cs of candidateStays) {
      for (const es of existingStays) {
        if (staysOverlapOrMatch(cs, es, referenceToday)) {
          return {
            kind: "double_booking",
            conflictingBookingId: existing.id,
            reason: `${existing.guestName} is already booked at ${existing.propertyName} for overlapping dates (${existing.checkInDate || "?"} → ${existing.checkOutDate || "?"}).`,
          };
        }
      }
    }

    // Non-overlapping stays: allow merging if Re Check-in slot is free.
    if (mergeTwoBookings(existing, candidate, referenceToday)) {
      return {
        kind: "merge_recheckin",
        targetBookingId: existing.id,
      };
    }

    return {
      kind: "double_booking",
      conflictingBookingId: existing.id,
      reason: `${existing.guestName} already has Check-in and Re Check-in dates at ${existing.propertyName}.`,
    };
  }

  return { kind: "none" };
}

export function mergeTwoBookings(
  primary: BookingInput,
  secondary: BookingInput,
  referenceToday: Date = localTodayUtc(),
): BookingInput | null {
  if (!sameGuestHotelPair(primary, secondary)) return null;

  const primaryStays = extractStays(primary, referenceToday);
  const secondaryStays = extractStays(secondary, referenceToday);

  // Never merge overlapping stays into Re Check-in; those are double bookings.
  for (const ps of primaryStays) {
    for (const ss of secondaryStays) {
      if (staysOverlapOrMatch(ps, ss, referenceToday)) {
        return null;
      }
    }
  }

  const combined = [...primaryStays, ...secondaryStays];

  const distinct: DateStay[] = [];
  const seen = new Set<string>();
  for (const s of combined) {
    const sig = staySignature(s, referenceToday);
    if (seen.has(sig)) continue;
    seen.add(sig);
    distinct.push(s);
  }

  if (distinct.length > 2) return null;

  distinct.sort((a, b) => {
    if (a.parsedIn && b.parsedIn) {
      return a.parsedIn.getTime() - b.parsedIn.getTime();
    }
    if (a.parsedIn) return -1;
    if (b.parsedIn) return 1;
    return 0;
  });

  const first = distinct[0];
  const second = distinct[1];

  const mergedNotes = [primary.notes.trim(), secondary.notes.trim()]
    .filter((n, idx, arr) => n && arr.indexOf(n) === idx)
    .join(" · ");

  const advanceRequired = primary.advanceRequired || secondary.advanceRequired;
  const advancePaid =
    advanceRequired &&
    (!primary.advanceRequired || primary.advancePaid) &&
    (!secondary.advanceRequired || secondary.advancePaid);

  const primaryNights = first
    ? computeNights(first.checkInDate, first.checkOutDate, referenceToday)
    : 0;
  const secondNights = second
    ? computeNights(second.checkInDate, second.checkOutDate, referenceToday)
    : 0;

  let totalNights = "";
  if (primaryNights > 0 || secondNights > 0) {
    totalNights = String(primaryNights + secondNights);
  } else {
    const n1 = Number(primary.totalNights) || 0;
    const n2 = Number(secondary.totalNights) || 0;
    totalNights =
      n1 + n2 > 0
        ? String(distinct.length === 1 ? Math.max(n1, n2) : n1 + n2)
        : primary.totalNights || secondary.totalNights;
  }

  return {
    ...(primary.id ? { id: primary.id } : {}),
    guestName: primary.guestName || secondary.guestName,
    propertyName: primary.propertyName || secondary.propertyName,
    city: primary.city || secondary.city,
    mealPlan: primary.mealPlan || secondary.mealPlan,
    totalPax: primary.totalPax || secondary.totalPax,
    totalAdults: primary.totalAdults || secondary.totalAdults,
    totalChildren: primary.totalChildren || secondary.totalChildren,
    totalNights,
    roomRequirement: primary.roomRequirement || secondary.roomRequirement,
    roomType: primary.roomType || secondary.roomType,
    checkInDate: first?.checkInDate ?? "",
    checkOutDate: first?.checkOutDate ?? "",
    reCheckInDate: second?.checkInDate ?? "",
    reCheckOutDate: second?.checkOutDate ?? "",
    status: primary.status,
    rate: primary.rate || secondary.rate,
    advanceRequired,
    advanceAmount: primary.advanceAmount || secondary.advanceAmount,
    advancePaid,
    notes: mergedNotes,
  };
}

export function mergeBookingInputs(
  items: BookingInput[],
  referenceToday: Date = localTodayUtc(),
): {
  bookings: BookingInput[];
  mergedCount: number;
  skippedDuplicates: number;
} {
  const result: BookingInput[] = [];
  let mergedCount = 0;
  let skippedDuplicates = 0;

  for (const item of items) {
    const conflict = checkSameHotelBooking(
      item,
      result,
      undefined,
      referenceToday,
    );
    if (conflict.kind === "double_booking") {
      skippedDuplicates++;
      continue;
    }

    let merged = false;
    for (let i = 0; i < result.length; i++) {
      const candidate = mergeTwoBookings(result[i], item, referenceToday);
      if (candidate) {
        result[i] = candidate;
        mergedCount++;
        merged = true;
        break;
      }
    }
    if (!merged) {
      result.push(item);
    }
  }

  return { bookings: result, mergedCount, skippedDuplicates };
}

export function countMergeableBookings(
  bookings: Booking[],
  referenceToday: Date = localTodayUtc(),
): number {
  const activeOnly = bookings.filter((b) => !b.isArchived);
  const { mergedCount } = mergeBookingInputs(activeOnly, referenceToday);
  return mergedCount;
}

export function computeCounts(bookings: Booking[]): BookingCounts {
  let all = 0;
  let pending = 0;
  let confirmation_pending = 0;
  let room_not_available = 0;
  let confirmed = 0;
  let cancelled = 0;
  let tomorrow_checkin = 0;
  let tomorrow_checkout = 0;
  let archive = 0;

  for (const b of bookings) {
    if (b.isArchived) {
      archive++;
      continue;
    }

    all++;
    if (b.status === "pending") pending++;
    else if (b.status === "confirmation_pending") confirmation_pending++;
    else if (b.status === "room_not_available") room_not_available++;
    else if (b.status === "confirmed") confirmed++;
    else if (b.status === "cancelled") cancelled++;

    if (b.tomorrowRole === "checkin" || b.tomorrowRole === "both") {
      tomorrow_checkin++;
    }
    if (b.tomorrowRole === "checkout" || b.tomorrowRole === "both") {
      tomorrow_checkout++;
    }
  }

  return {
    all,
    pending,
    confirmation_pending,
    room_not_available,
    confirmed,
    cancelled,
    tomorrow_checkin,
    tomorrow_checkout,
    archive,
  };
}
