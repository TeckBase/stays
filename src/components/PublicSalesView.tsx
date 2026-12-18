"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  computeCounts,
  matchesFilter,
  matchesSearch,
  sortBookings,
} from "@/lib/booking-format";
import type { Booking, BookingStatus, FilterKey } from "@/lib/types";

interface PublicSalesViewProps {
  initialUnlocked: boolean;
  initialEnabled: boolean;
  ownerEmail: string;
  initialBookings: Booking[];
}

const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "Not Sent",
  confirmation_pending: "Confirm Pending",
  room_not_available: "No Room",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
};

const FILTER_TABS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All Active" },
  { key: "confirmed", label: "Confirmed" },
  { key: "confirmation_pending", label: "Confirm Pending" },
  { key: "pending", label: "Not Sent" },
  { key: "room_not_available", label: "No Room" },
  { key: "cancelled", label: "Cancelled" },
  { key: "archive", label: "Past / Archive" },
];

export function PublicSalesView({
  initialUnlocked,
  initialEnabled,
  ownerEmail,
  initialBookings,
}: PublicSalesViewProps) {
  const [unlocked, setUnlocked] = useState(initialUnlocked);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [bookings, setBookings] = useState<Booking[]>(initialBookings);
  const [pin, setPin] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [unlocking, setUnlocking] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [selectedId, setSelectedId] = useState<string>(
    initialBookings[0]?.id ?? "",
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("stays-theme");
      const preferred: "dark" | "light" =
        stored === "light" || stored === "dark"
          ? stored
          : window.matchMedia?.("(prefers-color-scheme: light)").matches
            ? "light"
            : "dark";
      setTheme(preferred);
      document.documentElement.setAttribute("data-theme", preferred);
    } catch {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        window.localStorage.setItem("stays-theme", next);
      } catch {
        // ignore storage failure
      }
      return next;
    });
  }, []);

  const loadPublicBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/public/bookings", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setUnlocked(false);
        setBookings([]);
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { bookings: Booking[] };
      setBookings(data.bookings ?? []);
      setUnlocked(true);
      setEnabled(true);
    } catch {
      setUnlockError("Could not load bookings. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pin.replace(/\D/g, "").slice(0, 4);
    if (cleaned.length !== 4) {
      setUnlockError("Enter the 4-digit unlock code.");
      return;
    }

    setUnlocking(true);
    setUnlockError("");
    try {
      const res = await fetch("/api/public/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: cleaned }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
      };
      if (!res.ok) {
        if (data.code === "not_configured") {
          setEnabled(false);
        }
        setUnlockError(data.error || "Invalid 4-digit code.");
        return;
      }
      setPin("");
      await loadPublicBookings();
    } catch {
      setUnlockError("Network error while verifying code.");
    } finally {
      setUnlocking(false);
    }
  };

  const handleLock = async () => {
    try {
      await fetch("/api/public/lock", { method: "POST" });
    } catch {
      // ignore error
    }
    setUnlocked(false);
    setBookings([]);
    setSelectedId("");
    setMobileDetailOpen(false);
  };

  useEffect(() => {
    if (!unlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT";
      if (e.key === "/" && !inInput) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && searchQuery) {
        setSearchQuery("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [unlocked, searchQuery]);

  const counts = useMemo(() => computeCounts(bookings), [bookings]);

  const filteredBookings = useMemo(() => {
    const query = searchQuery.trim();
    const list = bookings.filter((b) => {
      if (query) {
        // When searching by guest/hotel name, match across active or selected tab;
        // if "all", search across ALL bookings including past/archived so salesmen find any guest!
        if (activeFilter !== "all" && !matchesFilter(b, activeFilter)) {
          return false;
        }
        return matchesSearch(b, query);
      }
      return matchesFilter(b, activeFilter);
    });
    return sortBookings(list, "checkin_asc");
  }, [bookings, activeFilter, searchQuery]);

  useEffect(() => {
    if (filteredBookings.length === 0) {
      setSelectedId("");
      setMobileDetailOpen(false);
      return;
    }
    if (!filteredBookings.some((b) => b.id === selectedId)) {
      setSelectedId(filteredBookings[0].id);
    }
  }, [filteredBookings, selectedId]);

  const selectedBooking = useMemo(
    () => filteredBookings.find((b) => b.id === selectedId) ?? null,
    [filteredBookings, selectedId],
  );

  if (!unlocked) {
    return (
      <main className="auth-shell">
        <div className="auth-card">
          <div className="auth-header">
            <div className="auth-brand">
              <div className="brand-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
                  <path
                    d="M4 19V7.5C4 6.12 5.12 5 6.5 5H17.5C18.88 5 20 6.12 20 7.5V19"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="square"
                  />
                  <path
                    d="M2.5 19H21.5"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="square"
                  />
                  <path
                    d="M8 10H11M13 10H16M8 14H11M13 14H16"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="square"
                  />
                </svg>
              </div>
              <div>
                <h1 className="brand-title">Stays · Sales View</h1>
                <p className="brand-sub">Read-only booking lookup</p>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={toggleTheme}
            >
              {theme === "dark" ? "☀ Light" : "☾ Dark"}
            </button>
          </div>

          {!enabled ? (
            <div className="auth-form">
              <div className="auth-alert auth-alert-err">
                Public booking lookup is currently locked. Ask{" "}
                <strong>{ownerEmail}</strong> to set a 4-digit unlock code in
                Stays.
              </div>
            </div>
          ) : (
            <form onSubmit={handleUnlock} className="auth-form">
              <div className="auth-subtitle">
                Enter the 4-digit code set by {ownerEmail} to view bookings.
              </div>

              {unlockError && (
                <div className="auth-alert auth-alert-err">{unlockError}</div>
              )}

              <div className="form-field">
                <label className="form-label" htmlFor="sales-pin">
                  4-Digit Unlock Code
                </label>
                <input
                  id="sales-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]{4}"
                  maxLength={4}
                  autoComplete="one-time-code"
                  className="input pin-input"
                  value={pin}
                  onChange={(e) =>
                    setPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  placeholder="• • • •"
                  autoFocus
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary auth-submit"
                disabled={unlocking || pin.length !== 4}
              >
                {unlocking ? "Checking…" : "Unlock Read-Only View"}
              </button>
            </form>
          )}
        </div>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-bar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
                <path
                  d="M4 19V7.5C4 6.12 5.12 5 6.5 5H17.5C18.88 5 20 6.12 20 7.5V19"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                />
                <path
                  d="M2.5 19H21.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                />
                <path
                  d="M8 10H11M13 10H16M8 14H11M13 14H16"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                />
              </svg>
            </div>
            <div>
              <h1 className="brand-title">Stays</h1>
              <p className="brand-sub">Salesman Read-Only</p>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-sm"
              onClick={loadPublicBookings}
              disabled={loading}
              title="Refresh bookings"
            >
              {loading ? "…" : "Refresh"}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={toggleTheme}
              title="Switch theme"
            >
              {theme === "dark" ? "☀" : "☾"}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={handleLock}
              title="Lock this public view"
            >
              Lock
            </button>
          </div>
        </div>

        <div className="search-wrap">
          <svg
            className="search-icon"
            viewBox="0 0 20 20"
            width="15"
            height="15"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="8.5"
              cy="8.5"
              r="5.5"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M12.8 12.8L17 17"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <input
            ref={searchRef}
            type="text"
            className="search-input"
            placeholder="Search guest name, hotel, or city (/)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
            >
              ×
            </button>
          )}
        </div>
      </header>

      <div className="filterbar">
        <div className="filterbar-row">
          <div className="desktop-tag-pills">
            {FILTER_TABS.map((tab) => {
              const count = counts[tab.key];
              const active = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  className={`filter-pill${active ? " active" : ""}${
                    !active && count === 0 ? " muted" : ""
                  }`}
                  onClick={() => setActiveFilter(tab.key)}
                >
                  {tab.key !== "all" && (
                    <span className={`status-dot dot-${tab.key}`} />
                  )}
                  <span>{tab.label}</span>
                  <span className="filter-count">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="mobile-only-tag-dropdown" style={{ width: "100%" }}>
            <select
              className="select select-sm"
              aria-label="Filter bookings by status"
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as FilterKey)}
            >
              {FILTER_TABS.map((tab) => (
                <option key={tab.key} value={tab.key}>
                  {tab.label} ({counts[tab.key]})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <main
        className={`workspace${mobileDetailOpen && selectedBooking ? " mobile-detail-active" : ""}`}
      >
        <section className="list-pane" aria-label="Bookings list">
          {filteredBookings.length === 0 ? (
            <div className="empty-state">
              <div>
                <strong>No matching bookings</strong>
                <div className="auth-note" style={{ marginTop: 6 }}>
                  {searchQuery
                    ? `No booking found for "${searchQuery}".`
                    : "No bookings in this status."}
                </div>
              </div>
            </div>
          ) : (
            filteredBookings.map((booking) => {
              const active = booking.id === selectedId;
              return (
                <button
                  key={booking.id}
                  type="button"
                  className={`booking-row${active ? " active" : ""}`}
                  onClick={() => {
                    setSelectedId(booking.id);
                    setMobileDetailOpen(true);
                  }}
                >
                  <div className="row-top">
                    <span className="row-guest">
                      {booking.guestName || "Unnamed guest"}
                    </span>
                    <span className={`badge badge-${booking.status}`}>
                      {STATUS_LABELS[booking.status]}
                    </span>
                  </div>
                  <div className="row-hotel">
                    {[booking.propertyName, booking.city]
                      .filter(Boolean)
                      .join(" · ") || "No hotel selected"}
                  </div>
                  <div className="row-meta">
                    <span>
                      {booking.checkInDate || "—"} → {booking.checkOutDate || "—"}
                    </span>
                    {booking.reCheckInDate && (
                      <span>Re: {booking.reCheckInDate}</span>
                    )}
                    {booking.isArchived && (
                      <span className="badge badge-muted">Past</span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </section>

        <section className="detail-pane" aria-label="Booking details">
          {!selectedBooking ? (
            <div className="empty-state">
              <div>
                <strong>Select a booking</strong>
                <div className="auth-note" style={{ marginTop: 6 }}>
                  Search a guest name above to inspect read-only details.
                </div>
              </div>
            </div>
          ) : (
            <div className="detail-stack">
              <div className="mobile-back-bar">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setMobileDetailOpen(false)}
                >
                  ← Back to List
                </button>
                <span className={`badge badge-${selectedBooking.status}`}>
                  {STATUS_LABELS[selectedBooking.status]}
                </span>
              </div>

              <div className="detail-header">
                <div style={{ minWidth: 0 }}>
                  <div className="detail-title-row">
                    <h2 className="detail-guest">
                      {selectedBooking.guestName || "Unnamed guest"}
                    </h2>
                    <span className={`badge badge-${selectedBooking.status}`}>
                      {STATUS_LABELS[selectedBooking.status]}
                    </span>
                    {selectedBooking.isArchived && (
                      <span className="badge badge-muted">Past / Archived</span>
                    )}
                  </div>
                  <div className="detail-property">
                    {[selectedBooking.propertyName, selectedBooking.city]
                      .filter(Boolean)
                      .join(" · ") || "No hotel selected"}
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-header-bar">
                  <h3 className="card-title">Stay &amp; Room Details</h3>
                  <span className="badge badge-muted">Read Only</span>
                </div>
                <div className="detail-grid">
                  <div>
                    <div className="field-label">Check-in / Check-out</div>
                    <div className="field-value strong tabular">
                      {selectedBooking.checkInDate || "—"} →{" "}
                      {selectedBooking.checkOutDate || "—"}
                    </div>
                  </div>

                  <div>
                    <div className="field-label">Re Check-in / Re Check-out</div>
                    <div className="field-value tabular">
                      {selectedBooking.reCheckInDate ||
                      selectedBooking.reCheckOutDate
                        ? `${selectedBooking.reCheckInDate || "—"} → ${
                            selectedBooking.reCheckOutDate || "—"
                          }`
                        : "—"}
                    </div>
                  </div>

                  <div>
                    <div className="field-label">Room Type &amp; Requirement</div>
                    <div className="field-value">
                      {[
                        selectedBooking.roomType,
                        selectedBooking.roomRequirement,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </div>
                  </div>

                  <div>
                    <div className="field-label">
                      Meal Plan · Pax · Adults · Child · Nights
                    </div>
                    <div className="field-value tabular">
                      {[
                        selectedBooking.mealPlan || "—",
                        selectedBooking.totalPax
                          ? `Pax: ${selectedBooking.totalPax}`
                          : "",
                        selectedBooking.totalAdults
                          ? `Adults: ${selectedBooking.totalAdults}`
                          : "",
                        selectedBooking.totalChildren
                          ? `Child: ${selectedBooking.totalChildren}`
                          : "",
                        selectedBooking.totalNights
                          ? `${selectedBooking.totalNights} Nights`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-header-bar">
                  <h3 className="card-title">Rate &amp; Advance Payment</h3>
                </div>
                <div className="detail-grid">
                  <div>
                    <div className="field-label">Rate</div>
                    <div
                      className={`field-value tabular${
                        selectedBooking.rate ? " strong" : ""
                      }`}
                    >
                      {selectedBooking.rate || "Not set"}
                    </div>
                  </div>

                  <div>
                    <div className="field-label">Advance Payment</div>
                    <div className="advance-row">
                      <span
                        className={`badge ${
                          !selectedBooking.advanceRequired
                            ? "badge-muted"
                            : selectedBooking.advancePaid
                              ? "badge-confirmed"
                              : "badge-confirmation_pending"
                        }`}
                      >
                        {!selectedBooking.advanceRequired
                          ? "Not Required"
                          : selectedBooking.advancePaid
                            ? "Required · Paid"
                            : "Required · Pending"}
                      </span>

                      {selectedBooking.advanceRequired &&
                        selectedBooking.advanceAmount && (
                          <strong className="tabular">
                            {selectedBooking.advanceAmount}
                          </strong>
                        )}
                    </div>
                  </div>
                </div>
              </div>

              {selectedBooking.notes && (
                <div className="card">
                  <div className="card-header-bar">
                    <h3 className="card-title">Notes</h3>
                  </div>
                  <div className="field-value" style={{ whiteSpace: "pre-wrap" }}>
                    {selectedBooking.notes}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
