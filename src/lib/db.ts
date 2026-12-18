import crypto from "node:crypto";
import dns from "node:dns";
import net from "node:net";
import { Pool, type PoolClient } from "pg";
import {
  encryptFourDigitPin,
  hashFourDigitPin,
} from "./public-access";
import {
  checkSameHotelBooking,
  computeCounts,
  computeNights,
  enrichBooking,
  formatTomorrowLabel,
  localTodayUtc,
  mergeTwoBookings,
  normalizeBookingInput,
  normalizeHotelKey,
  normalizeStatus,
} from "./booking-format";
import type {
  Booking,
  BookingInput,
  BookingsPayload,
  SavedHotel,
} from "./types";

const globalForPg = globalThis as unknown as {
  staysPgPool?: Pool;
  staysSchemaReady?: Promise<void>;
};

export class DoubleBookingError extends Error {
  readonly code = "double_booking";
  constructor(message: string) {
    super(message);
    this.name = "DoubleBookingError";
  }
}

function getPool(): Pool {
  if (!globalForPg.staysPgPool) {
    // Docker bridge networks typically lack IPv6 routing, while Neon resolves
    // AAAA records before A records; prefer IPv4 so connections don't ETIMEDOUT.
    dns.setDefaultResultOrder("ipv4first");
    net.setDefaultAutoSelectFamilyAttemptTimeout?.(1000);

    const connectionString =
      process.env.DATABASE_URL ??
      "postgresql://stays:stays_password@localhost:5432/stays";
    globalForPg.staysPgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
    });
    globalForPg.staysPgPool.on("error", (err) => {
      console.error("PostgreSQL pool idle client error:", err);
    });
  }
  return globalForPg.staysPgPool;
}

const SCHEMA_SQL = `
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
EXCEPTION
  WHEN insufficient_privilege THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_name TEXT NOT NULL DEFAULT '',
  property_name TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  meal_plan TEXT NOT NULL DEFAULT '',
  total_pax TEXT NOT NULL DEFAULT '',
  total_adults TEXT NOT NULL DEFAULT '',
  total_children TEXT NOT NULL DEFAULT '',
  total_nights TEXT NOT NULL DEFAULT '',
  room_requirement TEXT NOT NULL DEFAULT '',
  room_type TEXT NOT NULL DEFAULT '',
  check_in_date TEXT NOT NULL DEFAULT '',
  check_out_date TEXT NOT NULL DEFAULT '',
  re_check_in_date TEXT NOT NULL DEFAULT '',
  re_check_out_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  rate TEXT NOT NULL DEFAULT '',
  advance_required BOOLEAN NOT NULL DEFAULT FALSE,
  advance_amount TEXT NOT NULL DEFAULT '',
  advance_paid BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_updated_at ON bookings (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings (status);

CREATE TABLE IF NOT EXISTS saved_hotels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_name TEXT NOT NULL,
  property_key TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL DEFAULT '',
  default_room_type TEXT NOT NULL DEFAULT '',
  advance_required BOOLEAN NOT NULL DEFAULT FALSE,
  usage_count INTEGER NOT NULL DEFAULT 1,
  last_used TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS total_children TEXT NOT NULL DEFAULT '';
ALTER TABLE saved_hotels DROP COLUMN IF EXISTS default_meal_plan;
ALTER TABLE saved_hotels DROP COLUMN IF EXISTS last_rate;

CREATE INDEX IF NOT EXISTS idx_saved_hotels_last_used ON saved_hotels (last_used DESC);

CREATE TABLE IF NOT EXISTS public_access_config (
  id TEXT PRIMARY KEY,
  pin_hash TEXT NOT NULL DEFAULT '',
  pin_encrypted TEXT NOT NULL DEFAULT '',
  pin_version TEXT NOT NULL DEFAULT '',
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export async function ensureSchema(): Promise<void> {
  if (!globalForPg.staysSchemaReady) {
    globalForPg.staysSchemaReady = (async () => {
      await getPool().query(SCHEMA_SQL);
    })().catch((err) => {
      globalForPg.staysSchemaReady = undefined;
      throw err;
    });
  }
  return globalForPg.staysSchemaReady;
}

export async function checkDbHealth(): Promise<void> {
  await ensureSchema();
  await getPool().query("SELECT 1");
}

interface BookingRow {
  id: string;
  guest_name: string;
  property_name: string;
  city: string;
  meal_plan: string;
  total_pax: string;
  total_adults: string;
  total_children: string;
  total_nights: string;
  room_requirement: string;
  room_type: string;
  check_in_date: string;
  check_out_date: string;
  re_check_in_date: string;
  re_check_out_date: string;
  status: string;
  rate: string;
  advance_required: boolean;
  advance_amount: string;
  advance_paid: boolean;
  notes: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface HotelRow {
  property_name: string;
  city: string;
  default_room_type: string;
  advance_required: boolean;
  usage_count: number;
  last_used: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapBookingRow(row: BookingRow, referenceToday: Date): Booking {
  return enrichBooking(
    {
      id: row.id,
      guestName: row.guest_name,
      propertyName: row.property_name,
      city: row.city,
      mealPlan: row.meal_plan,
      totalPax: row.total_pax,
      totalAdults: row.total_adults,
      totalChildren: row.total_children ?? "",
      totalNights: row.total_nights,
      roomRequirement: row.room_requirement,
      roomType: row.room_type,
      checkInDate: row.check_in_date,
      checkOutDate: row.check_out_date,
      reCheckInDate: row.re_check_in_date,
      reCheckOutDate: row.re_check_out_date,
      status: normalizeStatus(row.status),
      rate: row.rate,
      advanceRequired: Boolean(row.advance_required),
      advanceAmount: row.advance_amount,
      advancePaid: Boolean(row.advance_paid),
      notes: row.notes,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    },
    referenceToday,
  );
}

function mapHotelRow(row: HotelRow): SavedHotel {
  return {
    propertyName: row.property_name,
    city: row.city,
    defaultRoomType: row.default_room_type,
    advanceRequired: Boolean(row.advance_required),
    usageCount: Number(row.usage_count) || 1,
    lastUsed: toIso(row.last_used),
  };
}

async function upsertHotelFromBooking(
  client: PoolClient,
  booking: BookingInput,
  incrementUsage: boolean,
): Promise<SavedHotel | null> {
  const name = booking.propertyName.trim().replace(/\s+/g, " ");
  if (!name) return null;
  const key = normalizeHotelKey(name);

  const res = await client.query<HotelRow>(
    `
    INSERT INTO saved_hotels (
      property_name, property_key, city, default_room_type,
      advance_required, usage_count, last_used
    )
    VALUES ($1, $2, $3, $4, $5, 1, NOW())
    ON CONFLICT (property_key) DO UPDATE SET
      property_name = EXCLUDED.property_name,
      city = CASE WHEN EXCLUDED.city <> '' THEN EXCLUDED.city ELSE saved_hotels.city END,
      default_room_type = CASE WHEN EXCLUDED.default_room_type <> '' THEN EXCLUDED.default_room_type ELSE saved_hotels.default_room_type END,
      advance_required = EXCLUDED.advance_required,
      usage_count = CASE WHEN $6 THEN saved_hotels.usage_count + 1 ELSE saved_hotels.usage_count END,
      last_used = NOW()
    RETURNING property_name, city, default_room_type, advance_required, usage_count, last_used
    `,
    [
      name,
      key,
      booking.city,
      booking.roomType,
      booking.advanceRequired,
      incrementUsage,
    ],
  );
  return res.rows[0] ? mapHotelRow(res.rows[0]) : null;
}

export async function listBookingsAndHotels(
  referenceToday: Date = localTodayUtc(),
): Promise<BookingsPayload> {
  await ensureSchema();
  const pool = getPool();

  const [bookingsRes, hotelsRes] = await Promise.all([
    pool.query<BookingRow>(
      `SELECT * FROM bookings ORDER BY updated_at DESC, created_at DESC`,
    ),
    pool.query<HotelRow>(
      `SELECT property_name, city, default_room_type, advance_required, usage_count, last_used
       FROM saved_hotels
       ORDER BY last_used DESC`,
    ),
  ]);

  const bookings = bookingsRes.rows.map((r) => mapBookingRow(r, referenceToday));
  const savedHotels = hotelsRes.rows.map(mapHotelRow);

  return {
    bookings,
    savedHotels,
    counts: computeCounts(bookings),
    tomorrowLabel: formatTomorrowLabel(referenceToday),
  };
}

async function loadCandidateExistingBookings(
  client: PoolClient,
  input: BookingInput,
  referenceToday: Date,
): Promise<Booking[]> {
  const guest = input.guestName.trim().toLowerCase();
  const prop = input.propertyName.trim().toLowerCase();
  if (!guest || !prop) return [];

  const res = await client.query<BookingRow>(
    `SELECT * FROM bookings
     WHERE LOWER(TRIM(guest_name)) = $1 AND LOWER(TRIM(property_name)) = $2
     ORDER BY created_at ASC`,
    [guest, prop],
  );
  return res.rows
    .map((r) => mapBookingRow(r, referenceToday))
    .filter((b) => !b.isArchived);
}

async function applyMergedBookingUpdate(
  client: PoolClient,
  targetId: string,
  merged: BookingInput,
  referenceToday: Date,
): Promise<Booking> {
  const updatedRes = await client.query<BookingRow>(
    `
    UPDATE bookings SET
      guest_name = $2,
      property_name = $3,
      city = $4,
      meal_plan = $5,
      total_pax = $6,
      total_adults = $7,
      total_children = $8,
      total_nights = $9,
      room_requirement = $10,
      room_type = $11,
      check_in_date = $12,
      check_out_date = $13,
      re_check_in_date = $14,
      re_check_out_date = $15,
      rate = $16,
      advance_required = $17,
      advance_amount = $18,
      advance_paid = $19,
      notes = $20,
      updated_at = NOW()
    WHERE id = $1
    RETURNING *
    `,
    [
      targetId,
      merged.guestName,
      merged.propertyName,
      merged.city,
      merged.mealPlan,
      merged.totalPax,
      merged.totalAdults,
      merged.totalChildren,
      merged.totalNights,
      merged.roomRequirement,
      merged.roomType,
      merged.checkInDate,
      merged.checkOutDate,
      merged.reCheckInDate,
      merged.reCheckOutDate,
      merged.rate,
      merged.advanceRequired,
      merged.advanceAmount,
      merged.advancePaid,
      merged.notes,
    ],
  );
  return mapBookingRow(updatedRes.rows[0], referenceToday);
}

export async function createBooking(
  rawInput: Partial<BookingInput>,
  options: { mergeReCheckIn?: boolean } = {},
  referenceToday: Date = localTodayUtc(),
): Promise<{ booking: Booking; savedHotel: SavedHotel | null; merged: boolean }> {
  await ensureSchema();
  const pool = getPool();
  const input = normalizeBookingInput(rawInput);
  if (!input.roomType) input.roomType = "Deluxe";
  const mergeReCheckIn = options.mergeReCheckIn ?? true;

  if (!input.totalNights) {
    const nights = computeNights(
      input.checkInDate,
      input.checkOutDate,
      referenceToday,
    );
    if (nights > 0) input.totalNights = String(nights);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existingList = await loadCandidateExistingBookings(
      client,
      input,
      referenceToday,
    );
    const conflict = checkSameHotelBooking(
      input,
      existingList,
      undefined,
      referenceToday,
    );

    if (conflict.kind === "double_booking") {
      throw new DoubleBookingError(conflict.reason);
    }

    if (conflict.kind === "merge_recheckin" && mergeReCheckIn) {
      const target = existingList.find((b) => b.id === conflict.targetBookingId);
      const merged = target
        ? mergeTwoBookings(target, input, referenceToday)
        : null;
      if (target && merged) {
        const updated = await applyMergedBookingUpdate(
          client,
          target.id,
          merged,
          referenceToday,
        );
        const savedHotel = await upsertHotelFromBooking(client, updated, false);
        await client.query("COMMIT");
        return { booking: updated, savedHotel, merged: true };
      }
    } else if (conflict.kind === "merge_recheckin" && !mergeReCheckIn) {
      throw new DoubleBookingError(
        `${input.guestName} already has a booking at ${input.propertyName}.`,
      );
    }

    const res = await client.query<BookingRow>(
      `
      INSERT INTO bookings (
        guest_name, property_name, city, meal_plan, total_pax, total_adults,
        total_children, total_nights, room_requirement, room_type, check_in_date,
        check_out_date, re_check_in_date, re_check_out_date, status, rate,
        advance_required, advance_amount, advance_paid, notes
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
      RETURNING *
      `,
      [
        input.guestName,
        input.propertyName,
        input.city,
        input.mealPlan,
        input.totalPax,
        input.totalAdults,
        input.totalChildren,
        input.totalNights,
        input.roomRequirement,
        input.roomType,
        input.checkInDate,
        input.checkOutDate,
        input.reCheckInDate,
        input.reCheckOutDate,
        input.status,
        input.rate,
        input.advanceRequired,
        input.advanceAmount,
        input.advancePaid,
        input.notes,
      ],
    );

    const savedHotel = await upsertHotelFromBooking(client, input, true);
    await client.query("COMMIT");
    return {
      booking: mapBookingRow(res.rows[0], referenceToday),
      savedHotel,
      merged: false,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function bulkCreateBookings(
  rawItems: Array<Partial<BookingInput>>,
  options: { mergeReCheckIn?: boolean } = {},
  referenceToday: Date = localTodayUtc(),
): Promise<{
  bookings: Booking[];
  savedHotels: SavedHotel[];
  mergedCount: number;
  skippedDuplicates: number;
}> {
  await ensureSchema();
  const pool = getPool();
  const client = await pool.connect();
  const mergeReCheckIn = options.mergeReCheckIn ?? true;

  try {
    await client.query("BEGIN");

    const allExistingRes = await client.query<BookingRow>(
      `SELECT * FROM bookings ORDER BY created_at ASC`,
    );
    const workingList: Array<BookingInput & { id?: string; _isNew?: boolean }> =
      allExistingRes.rows
        .map((r) => mapBookingRow(r, referenceToday))
        .filter((b) => !b.isArchived);

    const touchedIds = new Set<string>();
    const insertedRows: Booking[] = [];
    const hotelMap = new Map<string, SavedHotel>();
    let mergedCount = 0;
    let skippedDuplicates = 0;

    for (const raw of rawItems) {
      const input = normalizeBookingInput(raw);
      if (!input.roomType) input.roomType = "Deluxe";
      if (!input.totalNights) {
        const nights = computeNights(
          input.checkInDate,
          input.checkOutDate,
          referenceToday,
        );
        if (nights > 0) input.totalNights = String(nights);
      }

      const conflict = checkSameHotelBooking(
        input,
        workingList,
        undefined,
        referenceToday,
      );

      if (conflict.kind === "double_booking") {
        skippedDuplicates++;
        continue;
      }

      if (conflict.kind === "merge_recheckin") {
        if (!mergeReCheckIn) {
          skippedDuplicates++;
          continue;
        }
        const targetIdx = workingList.findIndex(
          (b) => b.id && b.id === conflict.targetBookingId,
        );
        if (targetIdx >= 0) {
          const merged = mergeTwoBookings(
            workingList[targetIdx],
            input,
            referenceToday,
          );
          if (merged) {
            const updated = await applyMergedBookingUpdate(
              client,
              workingList[targetIdx].id!,
              merged,
              referenceToday,
            );
            workingList[targetIdx] = updated;
            touchedIds.add(updated.id);
            mergedCount++;
            const hotel = await upsertHotelFromBooking(client, updated, false);
            if (hotel) hotelMap.set(normalizeHotelKey(hotel.propertyName), hotel);
            continue;
          }
        }
        skippedDuplicates++;
        continue;
      }

      const res = await client.query<BookingRow>(
        `
        INSERT INTO bookings (
          guest_name, property_name, city, meal_plan, total_pax, total_adults,
          total_children, total_nights, room_requirement, room_type, check_in_date,
          check_out_date, re_check_in_date, re_check_out_date, status, rate,
          advance_required, advance_amount, advance_paid, notes
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
        RETURNING *
        `,
        [
          input.guestName,
          input.propertyName,
          input.city,
          input.mealPlan,
          input.totalPax,
          input.totalAdults,
          input.totalChildren,
          input.totalNights,
          input.roomRequirement,
          input.roomType,
          input.checkInDate,
          input.checkOutDate,
          input.reCheckInDate,
          input.reCheckOutDate,
          input.status,
          input.rate,
          input.advanceRequired,
          input.advanceAmount,
          input.advancePaid,
          input.notes,
        ],
      );

      const inserted = mapBookingRow(res.rows[0], referenceToday);
      workingList.push(inserted);
      insertedRows.push(inserted);
      touchedIds.add(inserted.id);

      const hotel = await upsertHotelFromBooking(client, input, true);
      if (hotel) {
        hotelMap.set(normalizeHotelKey(hotel.propertyName), hotel);
      }
    }

    await client.query("COMMIT");

    const touchedBookings = workingList
      .filter((b): b is Booking => Boolean(b.id && touchedIds.has(b.id)))
      .reverse();

    return {
      bookings: touchedBookings,
      savedHotels: Array.from(hotelMap.values()),
      mergedCount,
      skippedDuplicates,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function mergeExistingReCheckIns(
  referenceToday: Date = localTodayUtc(),
): Promise<{ payload: BookingsPayload; mergedCount: number }> {
  await ensureSchema();
  const pool = getPool();
  const client = await pool.connect();
  let mergedCount = 0;

  try {
    await client.query("BEGIN");
    const res = await client.query<BookingRow>(
      `SELECT * FROM bookings ORDER BY created_at ASC`,
    );
    const rows = res.rows
      .map((r) => mapBookingRow(r, referenceToday))
      .filter((b) => !b.isArchived);
    const kept: Booking[] = [];
    const deletedIds: string[] = [];

    for (const current of rows) {
      let didMerge = false;
      for (let i = 0; i < kept.length; i++) {
        const merged = mergeTwoBookings(kept[i], current, referenceToday);
        if (merged) {
          kept[i] = enrichBooking(
            {
              ...kept[i],
              ...merged,
            },
            referenceToday,
          );
          deletedIds.push(current.id);
          mergedCount++;
          didMerge = true;
          break;
        }
      }
      if (!didMerge) {
        kept.push(current);
      }
    }

    for (const k of kept) {
      if (!k.reCheckInDate && !k.reCheckOutDate) continue;
      await applyMergedBookingUpdate(client, k.id, k, referenceToday);
    }

    if (deletedIds.length > 0) {
      await client.query(`DELETE FROM bookings WHERE id = ANY($1::uuid[])`, [
        deletedIds,
      ]);
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  const payload = await listBookingsAndHotels(referenceToday);
  return { payload, mergedCount };
}

export async function updateBooking(
  id: string,
  patch: Partial<BookingInput>,
  referenceToday: Date = localTodayUtc(),
): Promise<{ booking: Booking; savedHotel: SavedHotel | null } | null> {
  await ensureSchema();
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const existingRes = await client.query<BookingRow>(
      `SELECT * FROM bookings WHERE id = $1`,
      [id],
    );
    if (existingRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    const cur = mapBookingRow(existingRes.rows[0], referenceToday);
    const isFullEdit =
      patch.guestName !== undefined ||
      patch.propertyName !== undefined ||
      patch.checkInDate !== undefined;

    const merged = normalizeBookingInput({
      guestName: patch.guestName ?? cur.guestName,
      propertyName: patch.propertyName ?? cur.propertyName,
      city: patch.city ?? cur.city,
      mealPlan: patch.mealPlan ?? cur.mealPlan,
      totalPax: patch.totalPax ?? cur.totalPax,
      totalAdults: patch.totalAdults ?? cur.totalAdults,
      totalChildren: patch.totalChildren ?? cur.totalChildren,
      totalNights: patch.totalNights ?? cur.totalNights,
      roomRequirement: patch.roomRequirement ?? cur.roomRequirement,
      roomType: patch.roomType ?? cur.roomType,
      checkInDate: patch.checkInDate ?? cur.checkInDate,
      checkOutDate: patch.checkOutDate ?? cur.checkOutDate,
      reCheckInDate: patch.reCheckInDate ?? cur.reCheckInDate,
      reCheckOutDate: patch.reCheckOutDate ?? cur.reCheckOutDate,
      status: patch.status ?? cur.status,
      rate: patch.rate ?? cur.rate,
      advanceRequired:
        patch.advancePaid === true
          ? true
          : (patch.advanceRequired ?? cur.advanceRequired),
      advanceAmount: patch.advanceAmount ?? cur.advanceAmount,
      advancePaid: patch.advancePaid ?? cur.advancePaid,
      notes: patch.notes ?? cur.notes,
    });

    if (!merged.totalNights) {
      const nights = computeNights(
        merged.checkInDate,
        merged.checkOutDate,
        referenceToday,
      );
      if (nights > 0) merged.totalNights = String(nights);
    }

    if (isFullEdit) {
      const others = await loadCandidateExistingBookings(
        client,
        merged,
        referenceToday,
      );
      const conflict = checkSameHotelBooking(
        merged,
        others,
        id,
        referenceToday,
      );
      if (conflict.kind !== "none") {
        throw new DoubleBookingError(
          conflict.kind === "double_booking"
            ? conflict.reason
            : `${merged.guestName} already has a booking at ${merged.propertyName}.`,
        );
      }
    }

    const res = await client.query<BookingRow>(
      `
      UPDATE bookings SET
        guest_name = $2,
        property_name = $3,
        city = $4,
        meal_plan = $5,
        total_pax = $6,
        total_adults = $7,
        total_children = $8,
        total_nights = $9,
        room_requirement = $10,
        room_type = $11,
        check_in_date = $12,
        check_out_date = $13,
        re_check_in_date = $14,
        re_check_out_date = $15,
        status = $16,
        rate = $17,
        advance_required = $18,
        advance_amount = $19,
        advance_paid = $20,
        notes = $21,
        updated_at = NOW()
      WHERE id = $1
      RETURNING *
      `,
      [
        id,
        merged.guestName,
        merged.propertyName,
        merged.city,
        merged.mealPlan,
        merged.totalPax,
        merged.totalAdults,
        merged.totalChildren,
        merged.totalNights,
        merged.roomRequirement,
        merged.roomType,
        merged.checkInDate,
        merged.checkOutDate,
        merged.reCheckInDate,
        merged.reCheckOutDate,
        merged.status,
        merged.rate,
        merged.advanceRequired,
        merged.advanceAmount,
        merged.advancePaid,
        merged.notes,
      ],
    );

    const savedHotel = isFullEdit
      ? await upsertHotelFromBooking(client, merged, false)
      : null;

    await client.query("COMMIT");
    return {
      booking: mapBookingRow(res.rows[0], referenceToday),
      savedHotel,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteBooking(id: string): Promise<boolean> {
  await ensureSchema();
  const res = await getPool().query(`DELETE FROM bookings WHERE id = $1`, [id]);
  return (res.rowCount ?? 0) > 0;
}

export async function removeSavedHotel(propertyName: string): Promise<boolean> {
  await ensureSchema();
  const key = normalizeHotelKey(propertyName);
  if (!key) return false;
  const res = await getPool().query(
    `DELETE FROM saved_hotels WHERE property_key = $1 OR LOWER(TRIM(property_name)) = $1`,
    [key],
  );
  return (res.rowCount ?? 0) > 0;
}

export async function mergeSavedHotels(
  sourceNames: string[],
  targetName: string,
  referenceToday: Date = localTodayUtc(),
): Promise<{ payload: BookingsPayload; mergedHotelsCount: number }> {
  await ensureSchema();
  const pool = getPool();
  const client = await pool.connect();

  const cleanTarget = targetName.trim().replace(/\s+/g, " ");
  const targetKey = normalizeHotelKey(cleanTarget);
  const sourceKeys = Array.from(
    new Set(
      sourceNames
        .map((s) => normalizeHotelKey(s))
        .filter((k) => k && k !== targetKey),
    ),
  );

  let mergedHotelsCount = 0;

  try {
    await client.query("BEGIN");

    if (cleanTarget && sourceKeys.length > 0) {
      const targetRes = await client.query<HotelRow>(
        `SELECT property_name, city, default_room_type, advance_required, usage_count, last_used
         FROM saved_hotels
         WHERE property_key = $1`,
        [targetKey],
      );
      const sourceRes = await client.query<HotelRow>(
        `SELECT property_name, city, default_room_type, advance_required, usage_count, last_used
         FROM saved_hotels
         WHERE property_key = ANY($1::text[])`,
        [sourceKeys],
      );

      if (sourceRes.rows.length > 0) {
        let city = targetRes.rows[0]?.city ?? "";
        let defaultRoomType = targetRes.rows[0]?.default_room_type ?? "";
        let advanceRequired = Boolean(targetRes.rows[0]?.advance_required);
        let usageCount = Number(targetRes.rows[0]?.usage_count) || 0;
        let lastUsed = targetRes.rows[0]?.last_used
          ? new Date(targetRes.rows[0].last_used)
          : new Date(0);

        for (const src of sourceRes.rows) {
          if (!city && src.city) city = src.city;
          if (!defaultRoomType && src.default_room_type) {
            defaultRoomType = src.default_room_type;
          }
          advanceRequired = advanceRequired || Boolean(src.advance_required);
          usageCount += Number(src.usage_count) || 1;
          const srcDate = new Date(src.last_used);
          if (srcDate > lastUsed) lastUsed = srcDate;
        }

        await client.query(
          `
          INSERT INTO saved_hotels (
            property_name, property_key, city, default_room_type,
            advance_required, usage_count, last_used
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          ON CONFLICT (property_key) DO UPDATE SET
            property_name = EXCLUDED.property_name,
            city = EXCLUDED.city,
            default_room_type = EXCLUDED.default_room_type,
            advance_required = EXCLUDED.advance_required,
            usage_count = EXCLUDED.usage_count,
            last_used = EXCLUDED.last_used
          `,
          [
            cleanTarget,
            targetKey,
            city,
            defaultRoomType,
            advanceRequired,
            Math.max(1, usageCount),
            lastUsed.toISOString(),
          ],
        );

        await client.query(
          `DELETE FROM saved_hotels WHERE property_key = ANY($1::text[])`,
          [sourceKeys],
        );

        await client.query(
          `
          UPDATE bookings
          SET property_name = $1,
              city = CASE WHEN city = '' AND $3 <> '' THEN $3 ELSE city END,
              updated_at = NOW()
          WHERE LOWER(REGEXP_REPLACE(TRIM(property_name), '\\s+', ' ', 'g')) = ANY($2::text[])
          `,
          [cleanTarget, sourceKeys, city],
        );

        mergedHotelsCount = sourceRes.rows.length;
      }
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  const payload = await listBookingsAndHotels(referenceToday);
  return { payload, mergedHotelsCount };
}

interface LegacyStaysJson {
  bookings?: Array<Record<string, unknown>>;
  hotels?: Array<Record<string, unknown>>;
}

export async function importLegacyStaysJson(
  payload: LegacyStaysJson,
  referenceToday: Date = localTodayUtc(),
): Promise<{ importedBookings: number; importedHotels: number }> {
  await ensureSchema();
  const pool = getPool();
  const client = await pool.connect();

  let importedBookings = 0;
  let importedHotels = 0;

  try {
    await client.query("BEGIN");

    for (const raw of payload.bookings ?? []) {
      const b = normalizeBookingInput(raw);
      if (!b.totalNights) {
        const nights = computeNights(
          b.checkInDate,
          b.checkOutDate,
          referenceToday,
        );
        if (nights > 0) b.totalNights = String(nights);
      }
      const id =
        typeof raw.id === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          raw.id.trim(),
        )
          ? raw.id.trim()
          : null;
      const createdAt =
        typeof raw.createdAt === "string" && raw.createdAt.trim()
          ? raw.createdAt.trim()
          : null;
      const updatedAt =
        typeof raw.updatedAt === "string" && raw.updatedAt.trim()
          ? raw.updatedAt.trim()
          : null;

      if (id) {
        await client.query(
          `
          INSERT INTO bookings (
            id, guest_name, property_name, city, meal_plan, total_pax, total_adults,
            total_nights, room_requirement, room_type, check_in_date, check_out_date,
            re_check_in_date, re_check_out_date, status, rate, advance_required,
            advance_amount, advance_paid, notes, created_at, updated_at
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
                  COALESCE($21::timestamptz, NOW()), COALESCE($22::timestamptz, NOW()))
          ON CONFLICT (id) DO NOTHING
          `,
          [
            id,
            b.guestName,
            b.propertyName,
            b.city,
            b.mealPlan,
            b.totalPax,
            b.totalAdults,
            b.totalNights,
            b.roomRequirement,
            b.roomType,
            b.checkInDate,
            b.checkOutDate,
            b.reCheckInDate,
            b.reCheckOutDate,
            b.status,
            b.rate,
            b.advanceRequired,
            b.advanceAmount,
            b.advancePaid,
            b.notes,
            createdAt,
            updatedAt,
          ],
        );
      } else {
        await client.query(
          `
          INSERT INTO bookings (
            guest_name, property_name, city, meal_plan, total_pax, total_adults,
            total_nights, room_requirement, room_type, check_in_date, check_out_date,
            re_check_in_date, re_check_out_date, status, rate, advance_required,
            advance_amount, advance_paid, notes
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
          `,
          [
            b.guestName,
            b.propertyName,
            b.city,
            b.mealPlan,
            b.totalPax,
            b.totalAdults,
            b.totalNights,
            b.roomRequirement,
            b.roomType,
            b.checkInDate,
            b.checkOutDate,
            b.reCheckInDate,
            b.reCheckOutDate,
            b.status,
            b.rate,
            b.advanceRequired,
            b.advanceAmount,
            b.advancePaid,
            b.notes,
          ],
        );
      }
      importedBookings++;
    }

    for (const raw of payload.hotels ?? []) {
      const name =
        typeof raw.propertyName === "string"
          ? raw.propertyName.trim().replace(/\s+/g, " ")
          : "";
      if (!name) continue;
      const city = typeof raw.city === "string" ? raw.city.trim() : "";
      const roomType =
        typeof raw.defaultRoomType === "string"
          ? raw.defaultRoomType.trim()
          : "";
      const advanceRequired = Boolean(raw.advanceRequired);
      const usageCount = Math.max(1, Number(raw.usageCount) || 1);
      const lastUsed =
        typeof raw.lastUsed === "string" && raw.lastUsed.trim()
          ? raw.lastUsed.trim()
          : null;

      await client.query(
        `
        INSERT INTO saved_hotels (
          property_name, property_key, city, default_room_type,
          advance_required, usage_count, last_used
        )
        VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::timestamptz, NOW()))
        ON CONFLICT (property_key) DO UPDATE SET
          city = CASE WHEN EXCLUDED.city <> '' THEN EXCLUDED.city ELSE saved_hotels.city END,
          default_room_type = CASE WHEN EXCLUDED.default_room_type <> '' THEN EXCLUDED.default_room_type ELSE saved_hotels.default_room_type END
        `,
        [
          name,
          normalizeHotelKey(name),
          city,
          roomType,
          advanceRequired,
          usageCount,
          lastUsed,
        ],
      );
      importedHotels++;
    }

    await client.query("COMMIT");
    return { importedBookings, importedHotels };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export interface PublicAccessConfigRecord {
  enabled: boolean;
  pinHash: string;
  pinEncrypted: string;
  pinVersion: string;
  updatedBy: string;
  updatedAt: string;
}

export async function getPublicAccessConfig(): Promise<PublicAccessConfigRecord> {
  await ensureSchema();
  const res = await getPool().query<{
    enabled: boolean;
    pin_hash: string;
    pin_encrypted: string;
    pin_version: string;
    updated_by: string;
    updated_at: Date;
  }>(
    `SELECT enabled, pin_hash, pin_encrypted, pin_version, updated_by, updated_at
     FROM public_access_config
     WHERE id = 'default'
     LIMIT 1`,
  );
  const row = res.rows[0];
  if (!row) {
    return {
      enabled: false,
      pinHash: "",
      pinEncrypted: "",
      pinVersion: "",
      updatedBy: "",
      updatedAt: "",
    };
  }
  return {
    enabled: Boolean(row.enabled && row.pin_hash),
    pinHash: row.pin_hash,
    pinEncrypted: row.pin_encrypted,
    pinVersion: row.pin_version,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at ? row.updated_at.toISOString() : "",
  };
}

export async function setPublicAccessPin(
  pin: string,
  updatedBy: string,
): Promise<PublicAccessConfigRecord> {
  await ensureSchema();
  const pinHash = hashFourDigitPin(pin);
  const pinEncrypted = encryptFourDigitPin(pin);
  const pinVersion = crypto.randomUUID();
  const res = await getPool().query<{
    enabled: boolean;
    pin_hash: string;
    pin_encrypted: string;
    pin_version: string;
    updated_by: string;
    updated_at: Date;
  }>(
    `INSERT INTO public_access_config (
       id, pin_hash, pin_encrypted, pin_version, enabled, updated_by, updated_at
     )
     VALUES ('default', $1, $2, $3, TRUE, $4, NOW())
     ON CONFLICT (id) DO UPDATE SET
       pin_hash = EXCLUDED.pin_hash,
       pin_encrypted = EXCLUDED.pin_encrypted,
       pin_version = EXCLUDED.pin_version,
       enabled = TRUE,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()
     RETURNING enabled, pin_hash, pin_encrypted, pin_version, updated_by, updated_at`,
    [pinHash, pinEncrypted, pinVersion, updatedBy],
  );
  const row = res.rows[0];
  return {
    enabled: Boolean(row.enabled),
    pinHash: row.pin_hash,
    pinEncrypted: row.pin_encrypted,
    pinVersion: row.pin_version,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at ? row.updated_at.toISOString() : "",
  };
}

export async function disablePublicAccess(
  updatedBy: string,
): Promise<PublicAccessConfigRecord> {
  await ensureSchema();
  const pinVersion = crypto.randomUUID();
  const res = await getPool().query<{
    enabled: boolean;
    pin_hash: string;
    pin_encrypted: string;
    pin_version: string;
    updated_by: string;
    updated_at: Date;
  }>(
    `INSERT INTO public_access_config (
       id, pin_hash, pin_encrypted, pin_version, enabled, updated_by, updated_at
     )
     VALUES ('default', '', '', $1, FALSE, $2, NOW())
     ON CONFLICT (id) DO UPDATE SET
       pin_hash = '',
       pin_encrypted = '',
       pin_version = EXCLUDED.pin_version,
       enabled = FALSE,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()
     RETURNING enabled, pin_hash, pin_encrypted, pin_version, updated_by, updated_at`,
    [pinVersion, updatedBy],
  );
  const row = res.rows[0];
  return {
    enabled: Boolean(row.enabled),
    pinHash: row.pin_hash,
    pinEncrypted: row.pin_encrypted,
    pinVersion: row.pin_version,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at ? row.updated_at.toISOString() : "",
  };
}
