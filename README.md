# Stays

Hotel booking and WhatsApp query manager for **Sikkim Tours and Hotels**, built with **Next.js**, **PostgreSQL**, and **Docker**.

## Features

- Track bookings across **Not Sent** (queries not yet sent to the vendor), **Confirmation Pending**, **Room Not Available**, **Confirmed**, **Cancelled**, plus **Tomorrow Check-ins**, **Tomorrow Check-outs**, and an automatic **Archive** for past bookings.
- Import pasted WhatsApp booking queries in `Guest Name / Property Name / Check-in Date / Re Check-in Date` format, bulk import rows from Google Sheets / Excel (`.csv` / `.tsv`), or import an existing `stays.json` export.
- Export bookings to `.csv` or copy tab-separated rows directly for Google Sheets / Excel (`Guest Name`, `Property Name`, `City`, `Check-in Date`, `Check-out Date`, `Rate`, `No. of Rooms`, `Meal Plan`, `Adults`, `Total Pax`).
- Copy any booking back to the clipboard in the exact WhatsApp query format with one key press (`C`).
- Track **Rate**, whether **Advance Payment** is required, advance amount, and paid status.
- Automatically remembers previously used hotels in PostgreSQL (`saved_hotels`) for one-click reuse.
- Light and dark themes plus full keyboard navigation.

## Run with Docker

```sh
docker compose up --build -d
```

Open [http://localhost:4080](http://localhost:4080).

To run against **Neon** (using `.env.local`):

```sh
sudo docker compose -f docker-compose.neon.yml up --build -d
```

> Note: If running `docker` requires elevated permissions on your machine, use `sudo docker compose up --build -d` or ensure your user is in the `docker` group.

### Environment Variables

Defaults are configured in `docker-compose.yml` (see `.env.example` for local development):

- `DATABASE_URL` — PostgreSQL connection string (default inside Compose: `postgresql://stays:stays_password@db:5432/stays`)
- `NEON_AUTH_BASE_URL` — Neon Auth (Managed Better Auth) base URL
- `NEON_AUTH_COOKIE_SECRET` — 32+ character cookie signing secret (`openssl rand -base64 32`)
- `ALLOWED_AUTH_EMAILS` — optional comma-separated email allowlist for extra access restriction
- `APP_TIMEZONE` — IANA timezone for date/archive logic (defaults to `Asia/Kolkata`, safe on Vercel instead of reserved `TZ`)
- `POSTGRES_DB` — `stays`
- `POSTGRES_USER` — `stays`
- `POSTGRES_PASSWORD` — `stays_password`
- `APP_PORT` — host port for the Next.js app (`4080`)
- `PG_PORT` — host port for PostgreSQL (`5432`)

## Migrating existing desktop data (`stays.json`)

If you previously used the desktop app and have `~/.local/share/stays/stays.json`, open **Import Query** (`I`) → **Import stays.json** and select that file to import all bookings and saved hotels into PostgreSQL.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `N` | New booking |
| `I` | Import WhatsApp query |
| `E` | Edit selected booking |
| `C` | Copy WhatsApp query to clipboard |
| `H` | Open saved hotels |
| `F` | Toggle filters panel (City, Hotel, Advance, Meal Plan, Date Range, Sort) |
| `1`–`9` | Switch filter (`All`, `Not Sent`, `Confirmation Pending`, `Room Not Available`, `Confirmed`, `Cancelled`, `Tomorrow Check-in`, `Tomorrow Check-out`, `Archive`) |
| `/` | Search bookings |
| `Up` / `Down` | Select booking |
| `Delete` | Delete selected booking |
| `?` | Show or hide shortcuts |
| `Esc` | Close dialog or clear search |

## Tests

```sh
node --test tests/*.test.mts
```
