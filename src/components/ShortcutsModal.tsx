"use client";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: "N", action: "New booking" },
  { keys: "I", action: "Import WhatsApp query" },
  { keys: "E", action: "Edit selected booking" },
  { keys: "C", action: "Copy WhatsApp query" },
  { keys: "H", action: "Saved hotels" },
  { keys: "F", action: "Toggle filters panel" },
  { keys: "1–9", action: "Switch filter tab (9 = Archive)" },
  { keys: "/", action: "Search bookings" },
  { keys: "↑ / ↓ / J / K", action: "Navigate bookings" },
  { keys: "Delete", action: "Delete booking" },
  { keys: "?", action: "Show or hide shortcuts" },
  { keys: "Esc", action: "Close dialog or clear search" },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal modal-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard Shortcuts"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 className="modal-title">Keyboard Shortcuts</h2>
        </div>
        <div className="modal-body" style={{ gap: 6 }}>
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="shortcut-row">
              <span className="shortcut-key">{s.keys}</span>
              <span>{s.action}</span>
            </div>
          ))}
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
