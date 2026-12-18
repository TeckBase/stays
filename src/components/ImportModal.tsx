"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  mergeBookingInputs,
  parseWhatsAppQuery,
} from "@/lib/booking-format";
import {
  SHEET_BASE_HEADERS,
  parseSheetBookings,
} from "@/lib/sheet-format";
import type { BookingInput } from "@/lib/types";

interface ImportModalProps {
  open: boolean;
  importing: boolean;
  onClose: () => void;
  onImportText: (text: string) => Promise<void> | void;
  onImportSheetRows: (
    rows: BookingInput[],
    mergeReCheckIn: boolean,
  ) => Promise<void> | void;
  onImportStaysJson: (data: unknown) => Promise<void> | void;
}

type ImportTab = "whatsapp" | "sheet" | "json";

export function ImportModal({
  open,
  importing,
  onClose,
  onImportText,
  onImportSheetRows,
  onImportStaysJson,
}: ImportModalProps) {
  const [tab, setTab] = useState<ImportTab>("whatsapp");
  const [text, setText] = useState("");
  const [sheetText, setSheetText] = useState("");
  const [mergeReCheckIn, setMergeReCheckIn] = useState(true);
  const [fileError, setFileError] = useState("");
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const sheetInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setText("");
      setSheetText("");
      setFileError("");
    }
  }, [open]);

  const preview = useMemo(() => parseWhatsAppQuery(text), [text]);
  const hasPreview =
    Boolean(preview.guestName) ||
    Boolean(preview.propertyName) ||
    Boolean(preview.checkInDate);

  const sheetParsed = useMemo(
    () => parseSheetBookings(sheetText),
    [sheetText],
  );

  const previewResult = useMemo(() => {
    if (!mergeReCheckIn) {
      return {
        bookings: sheetParsed.bookings,
        mergedCount: 0,
        skippedDuplicates: 0,
      };
    }
    return mergeBookingInputs(sheetParsed.bookings);
  }, [sheetParsed.bookings, mergeReCheckIn]);

  const hasPreviewReCheckIn = useMemo(
    () => previewResult.bookings.some((b) => Boolean(b.reCheckInDate || b.reCheckOutDate)),
    [previewResult.bookings],
  );
  const hasPreviewChildren = useMemo(
    () => previewResult.bookings.some((b) => Boolean(b.totalChildren)),
    [previewResult.bookings],
  );

  if (!open) return null;

  async function handleJsonFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setFileError("");
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = JSON.parse(content);
      await onImportStaysJson(parsed);
    } catch {
      setFileError("Could not parse JSON file. Expected stays.json format.");
    } finally {
      e.target.value = "";
    }
  }

  async function handleSheetFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setFileError("");
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setSheetText(content);
    } catch {
      setFileError("Could not read spreadsheet file.");
    } finally {
      e.target.value = "";
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal${tab === "sheet" ? " modal-lg" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Import Bookings"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 className="modal-title">Import Bookings</h2>
          <div className="segmented" role="tablist" aria-label="Import mode">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "whatsapp"}
              className={`seg-btn${tab === "whatsapp" ? " active" : ""}`}
              onClick={() => {
                setFileError("");
                setTab("whatsapp");
              }}
            >
              WhatsApp Query
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "sheet"}
              className={`seg-btn${tab === "sheet" ? " active" : ""}`}
              onClick={() => {
                setFileError("");
                setTab("sheet");
              }}
            >
              Bulk Sheet (CSV / TSV)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "json"}
              className={`seg-btn${tab === "json" ? " active" : ""}`}
              onClick={() => {
                setFileError("");
                setTab("json");
              }}
            >
              stays.json
            </button>
          </div>
        </div>

        {tab === "whatsapp" && (
          <>
            <div className="modal-body">
              <div className="field-label" style={{ fontSize: 13 }}>
                Paste a query in Guest Name / Property Name / Check-in Date
                format:
              </div>

              <textarea
                className="textarea"
                autoFocus
                placeholder="Paste WhatsApp booking query here..."
                value={text}
                onChange={(e) => setText(e.target.value)}
              />

              {hasPreview && (
                <div className="subpanel">
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>
                    Detected: {preview.guestName || "Unnamed guest"} ·{" "}
                    {preview.propertyName || "No hotel"}
                  </div>
                  <div className="field-label" style={{ margin: 0 }}>
                    {preview.city || "—"} | {preview.checkInDate || "—"} →{" "}
                    {preview.checkOutDate || "—"} |{" "}
                    {preview.roomType || preview.roomRequirement || "—"}
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={importing}
                onClick={() => onImportText(text)}
              >
                {importing ? "Importing..." : "Import Booking"}
              </button>
            </div>
          </>
        )}

        {tab === "sheet" && (
          <>
            <div className="modal-body">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <label className="toggle-label">
                  <input
                    type="checkbox"
                    checked={mergeReCheckIn}
                    onChange={(e) => setMergeReCheckIn(e.target.checked)}
                  />
                  <span>
                    Merge same guest &amp; hotel stays into Re Check-in Date
                  </span>
                </label>
                <div>
                  <input
                    ref={sheetInputRef}
                    type="file"
                    accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
                    style={{ display: "none" }}
                    onChange={handleSheetFileChange}
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => sheetInputRef.current?.click()}
                  >
                    Upload CSV / TSV
                  </button>
                </div>
              </div>

              <div className="sheet-columns-hint">
                {SHEET_BASE_HEADERS.map((h) => (
                  <span key={h} className="sheet-col-chip">
                    {h}
                  </span>
                ))}
              </div>

              <textarea
                className="textarea"
                style={{ minHeight: 130, fontFamily: "ui-monospace, monospace", fontSize: 12 }}
                autoFocus
                placeholder={
                  "Paste with or without header row:\nRahul Sharma\tUdaan Woodberry\tGangtok\t18 Dec 2026\t21 Dec 2026\t₹4,500\t1 Double, 1 Triple\tMAP\t5\t5"
                }
                value={sheetText}
                onChange={(e) => setSheetText(e.target.value)}
              />

              {previewResult.bookings.length > 0 && (
                <div className="subpanel" style={{ padding: 0, overflow: "hidden" }}>
                  <div className="sheet-preview-meta">
                    <span>
                      <strong>{previewResult.bookings.length}</strong>{" "}
                      {previewResult.bookings.length === 1
                        ? "booking"
                        : "bookings"}{" "}
                      ready to import
                      {previewResult.mergedCount > 0 &&
                        ` (${previewResult.mergedCount} re-check-in merged)`}
                      {previewResult.skippedDuplicates > 0 &&
                        ` (${previewResult.skippedDuplicates} double booking blocked)`}
                    </span>
                    <span className="field-label" style={{ margin: 0 }}>
                      {sheetParsed.delimiter === "\t" ? "Tab-separated" : "CSV"}
                      {sheetParsed.hasHeader
                        ? " · Header mapped"
                        : " · Default column order"}
                    </span>
                  </div>
                  <div className="sheet-preview-wrap">
                    <table className="sheet-preview-table">
                      <thead>
                        <tr>
                          <th>Guest</th>
                          <th>Property</th>
                          <th>City</th>
                          <th>Check-in</th>
                          <th>Check-out</th>
                          {hasPreviewReCheckIn && <th>Re Check-in</th>}
                          {hasPreviewReCheckIn && <th>Re Check-out</th>}
                          <th>Rate</th>
                          <th>Rooms</th>
                          <th>Meal</th>
                          <th>Adults</th>
                          {hasPreviewChildren && <th>Child</th>}
                          <th>Pax</th>
                        </tr>
                      </thead>
                      <tbody>
                        {previewResult.bookings.slice(0, 50).map((r, idx) => (
                          <tr key={idx}>
                            <td>{r.guestName || "—"}</td>
                            <td>{r.propertyName || "—"}</td>
                            <td>{r.city || "—"}</td>
                            <td>{r.checkInDate || "—"}</td>
                            <td>{r.checkOutDate || "—"}</td>
                            {hasPreviewReCheckIn && (
                              <td>{r.reCheckInDate || "—"}</td>
                            )}
                            {hasPreviewReCheckIn && (
                              <td>{r.reCheckOutDate || "—"}</td>
                            )}
                            <td>{r.rate || "—"}</td>
                            <td>{r.roomRequirement || "—"}</td>
                            <td>{r.mealPlan || "—"}</td>
                            <td>{r.totalAdults || "—"}</td>
                            {hasPreviewChildren && (
                              <td>{r.totalChildren || "—"}</td>
                            )}
                            <td>{r.totalPax || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {fileError && (
                <div style={{ color: "var(--red)", fontSize: 13 }}>
                  {fileError}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={importing || previewResult.bookings.length === 0}
                onClick={() =>
                  onImportSheetRows(previewResult.bookings, mergeReCheckIn)
                }
              >
                {importing
                  ? "Importing..."
                  : `Import ${previewResult.bookings.length || ""} ${
                      previewResult.bookings.length === 1
                        ? "Booking"
                        : "Bookings"
                    }`}
              </button>
            </div>
          </>
        )}

        {tab === "json" && (
          <>
            <div className="modal-body">
              <div className="field-label" style={{ fontSize: 13 }}>
                Restore bookings and saved hotels from a legacy{" "}
                <code>stays.json</code> file:
              </div>
              <input
                ref={jsonInputRef}
                type="file"
                accept="application/json,.json"
                style={{ display: "none" }}
                onChange={handleJsonFileChange}
              />
              <div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={importing}
                  onClick={() => jsonInputRef.current?.click()}
                >
                  {importing ? "Importing..." : "Select stays.json File"}
                </button>
              </div>
              {fileError && (
                <div style={{ color: "var(--red)", fontSize: 13 }}>
                  {fileError}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
