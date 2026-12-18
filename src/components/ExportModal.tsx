"use client";

import { useEffect, useState } from "react";
import { exportBookingsToSheet } from "@/lib/sheet-format";
import type { Booking } from "@/lib/types";

interface ExportModalProps {
  open: boolean;
  activeBookings: Booking[];
  filteredBookings: Booking[];
  isFiltered: boolean;
  onClose: () => void;
  onCopySheet: (tsv: string, count: number) => Promise<void> | void;
}

export function ExportModal({
  open,
  activeBookings,
  filteredBookings,
  isFiltered,
  onClose,
  onCopySheet,
}: ExportModalProps) {
  const [scope, setScope] = useState<"filtered" | "all">("all");
  const [includeExtra, setIncludeExtra] = useState(false);

  useEffect(() => {
    if (open) {
      setScope(isFiltered ? "filtered" : "all");
    }
  }, [open, isFiltered]);

  if (!open) return null;

  const targetBookings = scope === "filtered" ? filteredBookings : activeBookings;

  function handleDownloadCsv() {
    const csv = exportBookingsToSheet(targetBookings, {
      format: "csv",
      includeExtraColumns: includeExtra,
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `stays-bookings-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onClose();
  }

  async function handleCopyTsv() {
    const tsv = exportBookingsToSheet(targetBookings, {
      format: "tsv",
      includeExtraColumns: includeExtra,
    });
    await onCopySheet(tsv, targetBookings.length);
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal modal-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Export Bookings"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 className="modal-title">Export to Sheet</h2>
        </div>

        <div className="modal-body">
          <div>
            <div className="field-label">Bookings to export</div>
            <div className="segmented" style={{ width: "100%" }}>
              <button
                type="button"
                className={`seg-btn${scope === "filtered" ? " active" : ""}`}
                style={{ flex: 1 }}
                onClick={() => setScope("filtered")}
              >
                Current view ({filteredBookings.length})
              </button>
              <button
                type="button"
                className={`seg-btn${scope === "all" ? " active" : ""}`}
                style={{ flex: 1 }}
                onClick={() => setScope("all")}
              >
                Active bookings ({activeBookings.length})
              </button>
            </div>
          </div>

          <label className="toggle-label">
            <input
              type="checkbox"
              checked={includeExtra}
              onChange={(e) => setIncludeExtra(e.target.checked)}
            />
            <span>Include Nights, Room Type, Status & Advance columns</span>
          </label>

          <div className="field-label" style={{ margin: 0, lineHeight: 1.5 }}>
            Base columns: Guest Name, Property Name, City, Check-in Date,
            Check-out Date, Rate, No. of Rooms, Meal Plan, Adults, Total Pax.
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn"
            disabled={targetBookings.length === 0}
            onClick={handleCopyTsv}
          >
            Copy for Sheets
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={targetBookings.length === 0}
            onClick={handleDownloadCsv}
          >
            Download CSV
          </button>
        </div>
      </div>
    </div>
  );
}
