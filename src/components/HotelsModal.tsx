"use client";

import { useEffect, useState } from "react";
import type { SavedHotel } from "@/lib/types";

interface HotelsModalProps {
  open: boolean;
  hotels: SavedHotel[];
  onClose: () => void;
  onUseHotel: (hotel: SavedHotel) => void;
  onRemoveHotel: (propertyName: string) => Promise<void> | void;
  onMergeHotels: (
    sourceNames: string[],
    targetName: string,
  ) => Promise<void> | void;
}

export function HotelsModal({
  open,
  hotels,
  onClose,
  onUseHotel,
  onRemoveHotel,
  onMergeHotels,
}: HotelsModalProps) {
  const [mergeMode, setMergeMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [targetName, setTargetName] = useState("");
  const [merging, setMerging] = useState(false);

  useEffect(() => {
    if (!open) {
      setMergeMode(false);
      setSelected([]);
      setTargetName("");
    }
  }, [open]);

  if (!open) return null;

  function toggleSelection(name: string) {
    setSelected((prev) => {
      const exists = prev.includes(name);
      const next = exists ? prev.filter((n) => n !== name) : [...prev, name];
      if (!exists && !targetName) {
        setTargetName(name);
      } else if (exists && targetName === name) {
        setTargetName(next[0] ?? "");
      }
      return next;
    });
  }

  async function handleMerge() {
    if (selected.length < 2 || !targetName.trim() || merging) return;
    setMerging(true);
    try {
      await onMergeHotels(selected, targetName.trim());
      setMergeMode(false);
      setSelected([]);
      setTargetName("");
    } finally {
      setMerging(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Saved Hotels"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h2 className="modal-title">Saved Hotels</h2>
            <span className="field-label" style={{ margin: 0 }}>
              {hotels.length} {hotels.length === 1 ? "hotel" : "hotels"}
            </span>
          </div>

          {hotels.length >= 2 && (
            <button
              type="button"
              className={`btn btn-sm${mergeMode ? " btn-filter-active" : ""}`}
              onClick={() => {
                setMergeMode((v) => !v);
                setSelected([]);
                setTargetName("");
              }}
            >
              {mergeMode ? "Cancel Merge" : "Merge Hotels"}
            </button>
          )}
        </div>

        <div className="modal-body" style={{ minHeight: 240 }}>
          {mergeMode && (
            <div className="subpanel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="field-label" style={{ margin: 0 }}>
                Select 2 or more hotels below, then choose or edit the merged
                hotel name. All matching bookings will be updated.
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  className="input input-sm"
                  placeholder="Target hotel name..."
                  value={targetName}
                  onChange={(e) => setTargetName(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={
                    selected.length < 2 || !targetName.trim() || merging
                  }
                  onClick={handleMerge}
                >
                  {merging
                    ? "Merging..."
                    : `Merge (${selected.length})`}
                </button>
              </div>
            </div>
          )}

          {hotels.length === 0 ? (
            <div className="empty-state" style={{ minHeight: 200 }}>
              Hotels you add to bookings are saved here automatically.
            </div>
          ) : (
            hotels.map((hotel) => {
              const meta = [
                hotel.defaultRoomType,
                hotel.advanceRequired ? "Advance Required" : "",
                `${hotel.usageCount} ${hotel.usageCount === 1 ? "stay" : "stays"}`,
              ]
                .filter(Boolean)
                .join(" · ");

              const isChecked = selected.includes(hotel.propertyName);

              return (
                <div key={hotel.propertyName} className="hotel-item">
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      minWidth: 0,
                    }}
                  >
                    {mergeMode && (
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelection(hotel.propertyName)}
                        aria-label={`Select ${hotel.propertyName} to merge`}
                      />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700 }}>
                        {hotel.city
                          ? `${hotel.propertyName} · ${hotel.city}`
                          : hotel.propertyName}
                      </div>
                      {meta && (
                        <div className="field-label" style={{ margin: "2px 0 0" }}>
                          {meta}
                        </div>
                      )}
                    </div>
                  </div>

                  {!mergeMode && (
                    <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          onClose();
                          onUseHotel(hotel);
                        }}
                      >
                        Use
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => onRemoveHotel(hotel.propertyName)}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
