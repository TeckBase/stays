"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Booking, BookingStatus } from "@/lib/types";

interface PublicSalesViewProps {
  initialUnlocked: boolean;
  initialEnabled: boolean;
  ownerEmail: string;
}

const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "Not Sent",
  confirmation_pending: "Confirm Pending",
  room_not_available: "No Room",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
};

export function PublicSalesView({
  initialUnlocked,
  initialEnabled,
  ownerEmail,
}: PublicSalesViewProps) {
  const [unlocked, setUnlocked] = useState(initialUnlocked);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [pin, setPin] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [unlocking, setUnlocking] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState<Booking[]>([]);
  const [expandedId, setExpandedId] = useState<string>("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const searchRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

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

  useEffect(() => {
    if (!unlocked) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      abortRef.current?.abort();
      setResults([]);
      setExpandedId("");
      setSearching(false);
      setSearchError("");
      return;
    }

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);
      setSearchError("");

      try {
        const res = await fetch(
          `/api/public/bookings?q=${encodeURIComponent(trimmed)}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (res.status === 401 || res.status === 403) {
          setUnlocked(false);
          setResults([]);
          setExpandedId("");
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { bookings?: Booking[] };
        const list = data.bookings ?? [];
        setResults(list);
        setExpandedId(list.length === 1 ? list[0].id : "");
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setSearchError("Could not search bookings. Please try again.");
      } finally {
        setSearching(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [unlocked, searchQuery]);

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
      setUnlocked(true);
      setEnabled(true);
    } catch {
      setUnlockError("Network error while verifying code.");
    } finally {
      setUnlocking(false);
    }
  };

  const handleLock = async () => {
    abortRef.current?.abort();
    try {
      await fetch("/api/public/lock", { method: "POST" });
    } catch {
      // ignore error
    }
    setUnlocked(false);
    setSearchQuery("");
    setResults([]);
    setExpandedId("");
  };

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
                <h1 className="brand-title">Stays</h1>
                <p className="brand-sub">Booking Lookup</p>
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
                Enter the 4-digit code set by {ownerEmail} to search bookings.
              </div>

              {unlockError && (
                <div className="auth-alert auth-alert-err">{unlockError}</div>
              )}

              <div className="form-field">
                <label className="form-label" htmlFor="public-pin">
                  4-Digit Unlock Code
                </label>
                <input
                  id="public-pin"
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
                {unlocking ? "Checking…" : "Unlock"}
              </button>
            </form>
          )}
        </div>
      </main>
    );
  }

  const trimmedQuery = searchQuery.trim();

  return (
    <div className="lookup-shell">
      <header className="lookup-topbar">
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
            <p className="brand-sub">Read-Only Lookup</p>
          </div>
        </div>

        <div className="topbar-actions">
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
            title="Lock lookup page"
          >
            Lock
          </button>
        </div>
      </header>

      <main className="lookup-main">
        <div className="lookup-search-card">
          <div className="search-wrap" style={{ maxWidth: "none" }}>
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
              placeholder="Search guest name, hotel, or city"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              autoFocus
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

          {trimmedQuery && !searching && !searchError && (
            <div className="lookup-meta">
              {results.length === 0
                ? `No booking found for "${trimmedQuery}".`
                : `${results.length} matching ${
                    results.length === 1 ? "booking" : "bookings"
                  }`}
            </div>
          )}
        </div>

        {searchError && (
          <div className="auth-alert auth-alert-err">{searchError}</div>
        )}

        {!trimmedQuery ? (
          <div className="lookup-empty card">
            <strong>Search for a booking</strong>
            <p className="auth-note" style={{ marginTop: 6 }}>
              Enter a guest name, hotel name, or city above to view read-only
              booking details.
            </p>
          </div>
        ) : searching && results.length === 0 ? (
          <div className="lookup-empty card">
            <span className="auth-note">Searching…</span>
          </div>
        ) : (
          <div className="lookup-results">
            {results.map((booking) => {
              const isOpen = expandedId === booking.id;
              return (
                <div
                  key={booking.id}
                  className={`card lookup-item${isOpen ? " active" : ""}`}
                >
                  <button
                    type="button"
                    className="lookup-item-trigger"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpandedId((prev) =>
                        prev === booking.id ? "" : booking.id,
                      )
                    }
                  >
                    <div className="row-top">
                      <span className="row-guest">
                        {booking.guestName || "Unnamed guest"}
                      </span>
                      <div className="lookup-badges">
                        {booking.isArchived && (
                          <span className="badge badge-muted">Past</span>
                        )}
                        <span className={`badge badge-${booking.status}`}>
                          {STATUS_LABELS[booking.status]}
                        </span>
                      </div>
                    </div>
                    <div className="row-hotel">
                      {[booking.propertyName, booking.city]
                        .filter(Boolean)
                        .join(" · ") || "No hotel selected"}
                    </div>
                    <div className="row-meta">
                      <span>
                        {booking.checkInDate || "—"} →{" "}
                        {booking.checkOutDate || "—"}
                      </span>
                      {booking.reCheckInDate && (
                        <span>Re: {booking.reCheckInDate}</span>
                      )}
                      {booking.rate && <span>{booking.rate}</span>}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="lookup-details">
                      <div className="detail-grid">
                        <div>
                          <div className="field-label">Check-in / Check-out</div>
                          <div className="field-value strong tabular">
                            {booking.checkInDate || "—"} →{" "}
                            {booking.checkOutDate || "—"}
                          </div>
                        </div>

                        {(booking.reCheckInDate || booking.reCheckOutDate) && (
                          <div>
                            <div className="field-label">
                              Re Check-in / Re Check-out
                            </div>
                            <div className="field-value tabular">
                              {booking.reCheckInDate || "—"} →{" "}
                              {booking.reCheckOutDate || "—"}
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="field-label">Room</div>
                          <div className="field-value">
                            {[booking.roomType, booking.roomRequirement]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </div>
                        </div>

                        <div>
                          <div className="field-label">Guests &amp; Meal</div>
                          <div className="field-value tabular">
                            {[
                              booking.mealPlan || "—",
                              booking.totalPax
                                ? `Pax: ${booking.totalPax}`
                                : "",
                              booking.totalAdults
                                ? `Adults: ${booking.totalAdults}`
                                : "",
                              booking.totalChildren
                                ? `Child: ${booking.totalChildren}`
                                : "",
                              booking.totalNights
                                ? `${booking.totalNights} Nights`
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        </div>

                        <div>
                          <div className="field-label">Rate</div>
                          <div className="field-value strong tabular">
                            {booking.rate || "Not set"}
                          </div>
                        </div>

                        <div>
                          <div className="field-label">Advance Payment</div>
                          <div className="advance-row">
                            <span
                              className={`badge ${
                                !booking.advanceRequired
                                  ? "badge-muted"
                                  : booking.advancePaid
                                    ? "badge-confirmed"
                                    : "badge-confirmation_pending"
                              }`}
                            >
                              {!booking.advanceRequired
                                ? "Not Required"
                                : booking.advancePaid
                                  ? "Required · Paid"
                                  : "Required · Pending"}
                            </span>
                            {booking.advanceRequired &&
                              booking.advanceAmount && (
                                <strong className="tabular">
                                  {booking.advanceAmount}
                                </strong>
                              )}
                          </div>
                        </div>
                      </div>

                      {booking.notes && (
                        <div style={{ marginTop: 12 }}>
                          <div className="field-label">Notes</div>
                          <div
                            className="field-value"
                            style={{ whiteSpace: "pre-wrap" }}
                          >
                            {booking.notes}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
