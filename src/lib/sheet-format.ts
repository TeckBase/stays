import {
  computeNights,
  emptyBookingInput,
  localTodayUtc,
  normalizeStatus,
} from "./booking-format.ts";
import type { Booking, BookingInput, BookingStatus } from "./types.ts";

export const SHEET_BASE_HEADERS = [
  "Guest Name",
  "Property Name",
  "City",
  "Check-in Date",
  "Check-out Date",
  "Rate",
  "No. of Rooms",
  "Meal Plan",
  "Adults",
  "Total Pax",
] as const;

export const SHEET_EXTRA_HEADERS = [
  "Children",
  "Nights",
  "Room Type",
  "Re Check-in Date",
  "Re Check-out Date",
  "Status",
  "Advance Required",
  "Advance Amount",
  "Advance Paid",
  "Notes",
] as const;

type SheetFieldKey = keyof Omit<BookingInput, "id">;

const DEFAULT_COLUMN_ORDER: SheetFieldKey[] = [
  "guestName",
  "propertyName",
  "city",
  "checkInDate",
  "checkOutDate",
  "rate",
  "roomRequirement",
  "mealPlan",
  "totalAdults",
  "totalPax",
];

function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADER_ALIASES: Record<string, SheetFieldKey> = {
  "guest name": "guestName",
  guest: "guestName",
  "property name": "propertyName",
  property: "propertyName",
  "hotel name": "propertyName",
  hotel: "propertyName",
  city: "city",
  destination: "city",
  location: "city",
  "check in date": "checkInDate",
  "check in": "checkInDate",
  "checkin date": "checkInDate",
  checkin: "checkInDate",
  "check out date": "checkOutDate",
  "check out": "checkOutDate",
  "checkout date": "checkOutDate",
  checkout: "checkOutDate",
  rate: "rate",
  tariff: "rate",
  price: "rate",
  "no of rooms": "roomRequirement",
  "no rooms": "roomRequirement",
  "number of rooms": "roomRequirement",
  rooms: "roomRequirement",
  "room requirement": "roomRequirement",
  "room req": "roomRequirement",
  "meal plan": "mealPlan",
  meal: "mealPlan",
  adults: "totalAdults",
  "total adults": "totalAdults",
  child: "totalChildren",
  children: "totalChildren",
  "total child": "totalChildren",
  "total children": "totalChildren",
  kids: "totalChildren",
  "total pax": "totalPax",
  pax: "totalPax",
  "room type": "roomType",
  nights: "totalNights",
  "total nights": "totalNights",
  "re check in date": "reCheckInDate",
  "re check in": "reCheckInDate",
  "re checkin date": "reCheckInDate",
  "recheckin date": "reCheckInDate",
  "re check out date": "reCheckOutDate",
  "re check out": "reCheckOutDate",
  "re checkout date": "reCheckOutDate",
  "recheckout date": "reCheckOutDate",
  status: "status",
  "advance required": "advanceRequired",
  "advance payment": "advanceRequired",
  "advance amount": "advanceAmount",
  advance: "advanceAmount",
  "advance paid": "advancePaid",
  notes: "notes",
  remarks: "notes",
};

function detectDelimiter(text: string): "\t" | "," {
  const sample = text.split(/\r?\n/).slice(0, 5).join("\n");
  let inQuotes = false;
  let tabs = 0;
  let commas = 0;
  for (let i = 0; i < sample.length; i++) {
    const ch = sample[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === "\t") tabs++;
      else if (ch === ",") commas++;
    }
  }
  if (tabs > 0 && tabs >= commas) return "\t";
  return tabs > 0 && commas === 0 ? "\t" : ",";
}

export function parseDelimitedRows(text: string): {
  delimiter: "\t" | ",";
  rows: string[][];
} {
  const cleaned = text.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(cleaned);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c !== "")) {
    rows.push(row);
  }

  return { delimiter, rows };
}

function parseBoolCell(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v === "yes" || v === "true" || v === "1" || v === "paid" || v === "required";
}

function stripUnit(raw: string, unitRe: RegExp): string {
  const trimmed = raw.trim();
  const m = trimmed.match(unitRe);
  return m?.[1] ? m[1] : trimmed;
}

export function parseSheetBookings(
  text: string,
  referenceToday: Date = localTodayUtc(),
): {
  delimiter: "\t" | ",";
  hasHeader: boolean;
  bookings: BookingInput[];
} {
  const { delimiter, rows } = parseDelimitedRows(text);
  if (rows.length === 0) {
    return { delimiter, hasHeader: false, bookings: [] };
  }

  const firstRow = rows[0];
  const headerMap: Array<SheetFieldKey | null> = firstRow.map(
    (cell) => HEADER_ALIASES[normalizeHeader(cell)] ?? null,
  );
  const matchedHeaders = headerMap.filter(Boolean).length;
  const hasHeader = matchedHeaders >= 2;

  const columnFields: Array<SheetFieldKey | null> = hasHeader
    ? headerMap
    : DEFAULT_COLUMN_ORDER;
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const bookings: BookingInput[] = [];
  for (const cells of dataRows) {
    const b = emptyBookingInput();
    for (let i = 0; i < columnFields.length; i++) {
      const field = columnFields[i];
      if (!field) continue;
      const val = (cells[i] ?? "").trim();
      if (!val) continue;

      if (field === "status") {
        b.status = normalizeStatus(val);
      } else if (field === "advanceRequired") {
        b.advanceRequired = parseBoolCell(val);
      } else if (field === "advancePaid") {
        b.advancePaid = parseBoolCell(val);
        if (b.advancePaid) b.advanceRequired = true;
      } else if (field === "advanceAmount") {
        b.advanceAmount = val;
        if (val.toLowerCase() !== "no") b.advanceRequired = true;
      } else if (field === "totalPax") {
        b.totalPax = stripUnit(val, /^(\d+)\s+adults?$/i);
      } else if (field === "totalNights") {
        b.totalNights = stripUnit(val, /^(\d+)\s+nights?$/i);
      } else {
        b[field] = val;
      }
    }

    if (
      !b.guestName &&
      !b.propertyName &&
      !b.city &&
      !b.checkInDate &&
      !b.checkOutDate &&
      !b.rate &&
      !b.roomRequirement
    ) {
      continue;
    }

    if (!b.totalNights) {
      const nights = computeNights(b.checkInDate, b.checkOutDate, referenceToday);
      if (nights > 0) b.totalNights = String(nights);
    }

    bookings.push(b);
  }

  return { delimiter, hasHeader, bookings };
}

function statusExportLabel(status: BookingStatus): string {
  if (status === "confirmation_pending") return "Confirmation Pending";
  if (status === "room_not_available") return "Room Not Available";
  if (status === "confirmed") return "Confirmed";
  if (status === "cancelled") return "Cancelled";
  return "Not Sent to Vendor";
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function escapeTsvCell(value: string): string {
  return value.replace(/[\t\r\n]+/g, " ").trim();
}

export function exportBookingsToSheet(
  bookings: Booking[],
  options: { format: "csv" | "tsv"; includeExtraColumns?: boolean },
): string {
  const includeExtra = Boolean(options.includeExtraColumns);
  const headers: string[] = [
    ...SHEET_BASE_HEADERS,
    ...(includeExtra ? SHEET_EXTRA_HEADERS : []),
  ];

  const rows: string[][] = [headers];
  for (const b of bookings) {
    const base = [
      b.guestName,
      b.propertyName,
      b.city,
      b.checkInDate,
      b.checkOutDate,
      b.rate,
      b.roomRequirement,
      b.mealPlan,
      b.totalAdults,
      b.totalPax,
    ];
    if (includeExtra) {
      base.push(
        b.totalChildren,
        b.totalNights,
        b.roomType,
        b.reCheckInDate,
        b.reCheckOutDate,
        statusExportLabel(b.status),
        b.advanceRequired ? "Yes" : "No",
        b.advanceAmount,
        b.advancePaid ? "Yes" : "No",
        b.notes,
      );
    }
    rows.push(base);
  }

  if (options.format === "tsv") {
    return rows.map((r) => r.map(escapeTsvCell).join("\t")).join("\n");
  }

  return (
    "\uFEFF" +
    rows.map((r) => r.map(escapeCsvCell).join(",")).join("\r\n")
  );
}
