"use client";

import { useEffect, useMemo, useState } from "react";
import {
  checkSameHotelBooking,
  computeNights,
  emptyBookingInput,
  formatRateCurrency,
} from "@/lib/booking-format";
import type {
  Booking,
  BookingInput,
  BookingStatus,
  SavedHotel,
} from "@/lib/types";
import { DatePicker } from "./DatePicker";

interface BookingModalProps {
  open: boolean;
  editingId: string;
  initialData: Partial<BookingInput> | null;
  existingBookings: Booking[];
  savedHotels: SavedHotel[];
  saving: boolean;
  serverError: string;
  onClose: () => void;
  onSubmit: (data: BookingInput, editingId: string) => Promise<void> | void;
}

const MEAL_PLANS = [
  { value: "", label: "Select Meal Plan" },
  { value: "EP", label: "EP (Room Only)" },
  { value: "CP", label: "CP (Breakfast)" },
  { value: "MAP", label: "MAP (Breakfast + Dinner)" },
  { value: "AP", label: "AP (All Meals)" },
] as const;

const STATUS_CHOICES: Array<{ code: BookingStatus; label: string }> = [
  { code: "pending", label: "Not Sent" },
  { code: "confirmation_pending", label: "Confirm Pending" },
  { code: "room_not_available", label: "No Room" },
  { code: "confirmed", label: "Confirmed" },
  { code: "cancelled", label: "Cancelled" },
];

export function BookingModal({
  open,
  editingId,
  initialData,
  existingBookings,
  savedHotels,
  saving,
  serverError,
  onClose,
  onSubmit,
}: BookingModalProps) {
  const [form, setForm] = useState<BookingInput>(emptyBookingInput());
  const [nightsManuallyEdited, setNightsManuallyEdited] = useState(false);
  const [paxManuallyEdited, setPaxManuallyEdited] = useState(false);
  const [confirmingStatusChange, setConfirmingStatusChange] = useState(false);

  const originalStatus: BookingStatus =
    (initialData?.status as BookingStatus) || "pending";

  useEffect(() => {
    if (!open) return;
    const base = emptyBookingInput();
    const merged: BookingInput = {
      ...base,
      ...initialData,
      roomType:
        initialData?.roomType !== undefined
          ? initialData.roomType || (editingId ? "" : "Deluxe")
          : "Deluxe",
      rate: formatRateCurrency(initialData?.rate),
      status: (initialData?.status as BookingStatus) || "pending",
      advanceRequired: Boolean(initialData?.advanceRequired),
      advancePaid: Boolean(initialData?.advancePaid),
    };
    setForm(merged);
    setNightsManuallyEdited(Boolean(editingId && merged.totalNights));
    setPaxManuallyEdited(Boolean(editingId && merged.totalPax));
    setConfirmingStatusChange(false);
  }, [open, editingId, initialData]);

  const hotelMatches = useMemo(() => {
    const needle = form.propertyName.trim().toLowerCase();
    return savedHotels
      .filter(
        (h) =>
          !needle ||
          h.propertyName.toLowerCase().includes(needle) ||
          h.city.toLowerCase().includes(needle),
      )
      .slice(0, 8);
  }, [savedHotels, form.propertyName]);

  const sameHotelConflict = useMemo(
    () =>
      checkSameHotelBooking(
        form,
        existingBookings,
        editingId || undefined,
      ),
    [form, existingBookings, editingId],
  );

  const isDoubleBooking =
    sameHotelConflict.kind === "double_booking" ||
    (Boolean(editingId) && sameHotelConflict.kind === "merge_recheckin");

  const hasCustomMealPlan = useMemo(
    () =>
      Boolean(form.mealPlan) &&
      !MEAL_PLANS.some(
        (m) => m.value.toLowerCase() === form.mealPlan.trim().toLowerCase(),
      ),
    [form.mealPlan],
  );

  if (!open) return null;

  function updateDates(nextCheckIn: string, nextCheckOut: string) {
    setForm((prev) => {
      const next = {
        ...prev,
        checkInDate: nextCheckIn,
        checkOutDate: nextCheckOut,
      };
      if (!nightsManuallyEdited) {
        const n = computeNights(nextCheckIn, nextCheckOut);
        next.totalNights = n > 0 ? String(n) : "";
      }
      return next;
    });
  }

  function updateGuests(nextAdults: string, nextChildren: string) {
    setForm((prev) => {
      const next = {
        ...prev,
        totalAdults: nextAdults,
        totalChildren: nextChildren,
      };
      if (!paxManuallyEdited) {
        const aTrim = nextAdults.trim();
        const cTrim = nextChildren.trim();
        const aNum = /^\d+$/.test(aTrim) ? Number(aTrim) : null;
        const cNum =
          cTrim === "" ? 0 : /^\d+$/.test(cTrim) ? Number(cTrim) : null;
        if (aNum !== null && cNum !== null) {
          const total = aNum + cNum;
          next.totalPax = total > 0 ? String(total) : "";
        }
      }
      return next;
    });
  }

  function applyHotel(hotel: SavedHotel) {
    setForm((prev) => ({
      ...prev,
      propertyName: hotel.propertyName,
      city: hotel.city || prev.city,
      roomType:
        prev.roomType.trim() && prev.roomType.trim() !== "Deluxe"
          ? prev.roomType
          : hotel.defaultRoomType || prev.roomType || "Deluxe",
      advanceRequired: prev.advanceRequired || hotel.advanceRequired,
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isDoubleBooking) return;

    if (
      editingId &&
      originalStatus === "confirmed" &&
      form.status !== "confirmed" &&
      !confirmingStatusChange
    ) {
      setConfirmingStatusChange(true);
      return;
    }

    const formattedRate = formatRateCurrency(form.rate);
    await onSubmit(
      {
        ...form,
        roomType: form.roomType.trim() || "Deluxe",
        rate: formattedRate,
      },
      editingId,
    );
  }

  const targetStatusLabel =
    STATUS_CHOICES.find((s) => s.code === form.status)?.label ?? form.status;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={editingId ? "Edit Booking" : "New Booking"}
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="modal-header">
            <h2 className="modal-title">
              {editingId ? "Edit Booking" : "New Booking"}
            </h2>
            <div className="segmented" role="radiogroup" aria-label="Status">
              {STATUS_CHOICES.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  role="radio"
                  aria-checked={form.status === opt.code}
                  className={`seg-btn${form.status === opt.code ? " active" : ""}`}
                  onClick={() => {
                    setConfirmingStatusChange(false);
                    setForm((prev) => ({ ...prev, status: opt.code }));
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="modal-body">
            {confirmingStatusChange && (
              <div className="alert-banner alert-error" role="alert">
                This booking is currently <strong>Confirmed</strong>. Click{" "}
                <strong>Confirm &amp; Save</strong> below to change its status
                to <strong>{targetStatusLabel}</strong>.
              </div>
            )}

            {isDoubleBooking && (
              <div className="alert-banner alert-error" role="alert">
                {sameHotelConflict.kind === "double_booking"
                  ? sameHotelConflict.reason
                  : `${form.guestName} already has a booking at ${form.propertyName}.`}
              </div>
            )}

            {!editingId && sameHotelConflict.kind === "merge_recheckin" && (
              <div className="alert-banner alert-info">
                Same guest &amp; hotel found — dates will be merged into{" "}
                <strong>Re Check-in Date</strong> on the existing booking.
              </div>
            )}

            {serverError && !isDoubleBooking && (
              <div className="alert-banner alert-error" role="alert">
                {serverError}
              </div>
            )}

            <div className="form-row">
              <div>
                <label className="field-label">Guest Name</label>
                <input
                  className="input"
                  autoFocus
                  placeholder="e.g. Rahul Sharma"
                  value={form.guestName}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, guestName: e.target.value }))
                  }
                />
              </div>
              <div>
                <label className="field-label">City</label>
                <input
                  className="input"
                  placeholder="e.g. Gangtok"
                  value={form.city}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, city: e.target.value }))
                  }
                />
              </div>
            </div>

            <div>
              <label className="field-label">Property Name</label>
              <input
                className="input"
                placeholder="Hotel or resort name"
                value={form.propertyName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, propertyName: e.target.value }))
                }
              />
            </div>

            {hotelMatches.length > 0 && (
              <div className="chips-row">
                <span className="field-label" style={{ margin: 0 }}>
                  Saved hotels:
                </span>
                {hotelMatches.map((h) => (
                  <button
                    key={h.propertyName}
                    type="button"
                    className="chip"
                    onClick={() => applyHotel(h)}
                  >
                    {h.city ? `${h.propertyName} · ${h.city}` : h.propertyName}
                  </button>
                ))}
              </div>
            )}

            <div className="form-row-3">
              <div>
                <label className="field-label">Room Type</label>
                <input
                  className="input"
                  placeholder="Deluxe"
                  value={form.roomType}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, roomType: e.target.value }))
                  }
                />
              </div>
              <div>
                <label className="field-label">Room Requirement</label>
                <input
                  className="input"
                  placeholder="e.g. 1 Double, 1 Triple"
                  value={form.roomRequirement}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, roomRequirement: e.target.value }))
                  }
                />
              </div>
              <div>
                <label className="field-label">Meal Plan</label>
                <select
                  className="select"
                  aria-label="Meal Plan"
                  value={form.mealPlan}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, mealPlan: e.target.value }))
                  }
                >
                  {MEAL_PLANS.map((m) => (
                    <option key={m.label} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                  {hasCustomMealPlan && (
                    <option value={form.mealPlan}>{form.mealPlan}</option>
                  )}
                </select>
              </div>
            </div>

            <div className="form-row-4">
              <div>
                <label className="field-label">Adults</label>
                <input
                  className="input"
                  placeholder="e.g. 4"
                  value={form.totalAdults}
                  onChange={(e) =>
                    updateGuests(e.target.value, form.totalChildren)
                  }
                />
              </div>
              <div>
                <label className="field-label">Child</label>
                <input
                  className="input"
                  placeholder="e.g. 2"
                  value={form.totalChildren}
                  onChange={(e) =>
                    updateGuests(form.totalAdults, e.target.value)
                  }
                />
              </div>
              <div>
                <label className="field-label">Total Pax</label>
                <input
                  className="input"
                  placeholder="Auto"
                  value={form.totalPax}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPaxManuallyEdited(v.trim() !== "");
                    setForm((p) => ({ ...p, totalPax: v }));
                  }}
                />
              </div>
              <div>
                <label className="field-label">Total Nights</label>
                <input
                  className="input"
                  placeholder="Auto"
                  value={form.totalNights}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNightsManuallyEdited(v.trim() !== "");
                    setForm((p) => ({ ...p, totalNights: v }));
                  }}
                />
              </div>
            </div>

            <div className="form-row">
              <div>
                <label className="field-label">Check-in Date</label>
                <DatePicker
                  ariaLabel="Check-in Date"
                  placeholder="Select check-in date"
                  value={form.checkInDate}
                  onChange={(val) => updateDates(val, form.checkOutDate)}
                />
              </div>
              <div>
                <label className="field-label">Check-out Date</label>
                <DatePicker
                  ariaLabel="Check-out Date"
                  placeholder="Select check-out date"
                  value={form.checkOutDate}
                  defaultFocusDate={form.checkInDate}
                  onChange={(val) => updateDates(form.checkInDate, val)}
                />
              </div>
            </div>

            <div className="form-row">
              <div>
                <label className="field-label">Re Check-in Date (optional)</label>
                <DatePicker
                  ariaLabel="Re Check-in Date"
                  placeholder="Select re check-in date"
                  value={form.reCheckInDate}
                  defaultFocusDate={form.checkOutDate || form.checkInDate}
                  onChange={(val) =>
                    setForm((p) => ({ ...p, reCheckInDate: val }))
                  }
                />
              </div>
              <div>
                <label className="field-label">Re Check-out Date (optional)</label>
                <DatePicker
                  ariaLabel="Re Check-out Date"
                  placeholder="Select re check-out date"
                  value={form.reCheckOutDate}
                  defaultFocusDate={form.reCheckInDate || form.checkOutDate}
                  onChange={(val) =>
                    setForm((p) => ({ ...p, reCheckOutDate: val }))
                  }
                />
              </div>
            </div>

            <div className="subpanel">
              <div className="field-label" style={{ fontWeight: 700, marginBottom: 8 }}>
                Rate &amp; Advance Payment
              </div>
              <div className="form-row" style={{ alignItems: "center" }}>
                <input
                  className="input"
                  placeholder="Rate (e.g. ₹900.00)"
                  value={form.rate}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, rate: e.target.value }))
                  }
                  onBlur={() =>
                    setForm((p) => ({
                      ...p,
                      rate: formatRateCurrency(p.rate),
                    }))
                  }
                />
                <label className="toggle-label">
                  <input
                    type="checkbox"
                    checked={form.advanceRequired}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        advanceRequired: e.target.checked,
                        advancePaid: e.target.checked ? p.advancePaid : false,
                      }))
                    }
                  />
                  <span>Advance Required</span>
                </label>
              </div>
              {form.advanceRequired && (
                <div className="form-row" style={{ alignItems: "center", marginTop: 10 }}>
                  <input
                    className="input"
                    placeholder="Advance Amount (e.g. ₹5,000.00)"
                    value={form.advanceAmount}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, advanceAmount: e.target.value }))
                    }
                  />
                  <label className="toggle-label">
                    <input
                      type="checkbox"
                      checked={form.advancePaid}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, advancePaid: e.target.checked }))
                      }
                    />
                    <span>Advance Paid</span>
                  </label>
                </div>
              )}
            </div>

            <div>
              <label className="field-label">Notes / Vendor Contact (optional)</label>
              <input
                className="input"
                placeholder="Phone number, remarks, special requests..."
                value={form.notes}
                onChange={(e) =>
                  setForm((p) => ({ ...p, notes: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving || isDoubleBooking}
            >
              {saving
                ? "Saving..."
                : confirmingStatusChange
                  ? "Confirm & Save"
                  : "Save Booking"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
