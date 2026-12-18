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
