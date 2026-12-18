"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

interface PublicPinModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string, error?: boolean) => void;
}

interface PublicSettingsResponse {
  ownerEmail: string;
  isOwner: boolean;
  enabled: boolean;
  pin: string | null;
  updatedBy: string;
  updatedAt: string;
  error?: string;
}

export function PublicPinModal({
  open,
  onClose,
  onNotify,
}: PublicPinModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<PublicSettingsResponse | null>(null);
  const [newPin, setNewPin] = useState("");
  const [error, setError] = useState("");
  const [publicUrl, setPublicUrl] = useState("/view");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPublicUrl(`${window.location.origin}/view`);
    }
  }, [open]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/public/settings", { cache: "no-store" });
      const data = (await res.json()) as PublicSettingsResponse;
      if (!res.ok) {
        setError(data.error || "Could not load public access settings.");
        return;
      }
      setSettings(data);
      setNewPin(data.pin ?? "");
    } catch {
      setError("Failed to load public access settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      loadSettings();
    }
  }, [open, loadSettings]);

  if (!open) return null;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      onNotify("Copied public lookup link");
    } catch {
      onNotify("Copy failed — select and copy the URL", true);
    }
  };

  const handleSavePin = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newPin.replace(/\D/g, "").slice(0, 4);
    if (cleaned.length !== 4) {
      setError("Enter a 4-digit numeric code (e.g. 4829).");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/public/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set", pin: cleaned }),
      });
      const data = (await res.json()) as PublicSettingsResponse;
      if (!res.ok) {
        setError(data.error || "Could not save 4-digit code.");
        return;
      }
      setSettings(data);
      setNewPin(data.pin ?? cleaned);
      onNotify(`Public 4-digit code updated (${cleaned})`);
    } catch {
      setError("Failed to save 4-digit code.");
    } finally {
      setSaving(false);
    }
  };

  const handleDisable = async () => {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/public/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disable" }),
      });
      const data = (await res.json()) as PublicSettingsResponse;
      if (!res.ok) {
        setError(data.error || "Could not disable public access.");
        return;
      }
      setSettings(data);
      setNewPin("");
      onNotify("Public view disabled");
    } catch {
      setError("Failed to disable public access.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal modal-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Public Booking Lookup & PIN"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 className="modal-title">Public Lookup Link &amp; PIN</h2>
        </div>

        <div className="modal-body">
          <div className="form-field">
            <span className="form-label">Public URL (Read-Only)</span>
            <div className="public-url-row">
              <input
                type="text"
                className="input"
                value={publicUrl}
                readOnly
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleCopyUrl}
              >
                Copy
              </button>
              <a
                href="/view"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm btn-ghost"
                style={{ textDecoration: "none" }}
              >
                Open
              </a>
            </div>
          </div>

          {error && <div className="auth-alert auth-alert-err">{error}</div>}

          {loading ? (
            <div className="auth-note">Loading PIN settings…</div>
          ) : settings ? (
            <>
              <div className="card" style={{ padding: 12 }}>
                <div className="card-header-bar" style={{ marginBottom: 6 }}>
                  <span className="form-label">Status</span>
                  <span
                    className={`badge ${
                      settings.enabled ? "badge-confirmed" : "badge-muted"
                    }`}
                  >
                    {settings.enabled ? "Unlocked by PIN" : "Disabled"}
                  </span>
                </div>
                <div className="auth-note">
                  {settings.enabled && settings.pin ? (
                    <>
                      Active 4-digit code:{" "}
                      <strong className="tabular">{settings.pin}</strong>
                    </>
                  ) : settings.enabled ? (
                    "A 4-digit unlock code is active."
                  ) : (
                    "No 4-digit code is set. Visitors cannot view bookings."
                  )}
                </div>
              </div>

              {settings.isOwner ? (
                <form onSubmit={handleSavePin} className="auth-form">
                  <div className="form-field">
                    <label className="form-label" htmlFor="admin-public-pin">
                      Set 4-Digit Unlock Code
                    </label>
                    <input
                      id="admin-public-pin"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{4}"
                      maxLength={4}
                      className="input pin-input"
                      value={newPin}
                      onChange={(e) =>
                        setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                      }
                      placeholder="4 digits (e.g. 4829)"
                    />
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={saving || newPin.length !== 4}
                      style={{ flex: 1 }}
                    >
                      {saving ? "Saving…" : "Save 4-Digit Code"}
                    </button>
                    {settings.enabled && (
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={saving}
                        onClick={handleDisable}
                      >
                        Disable
                      </button>
                    )}
                  </div>
                  <p className="auth-note">
                    Changing or disabling the code automatically signs out any
                    open public lookup sessions.
                  </p>
                </form>
              ) : (
                <div className="auth-alert auth-alert-err">
                  Only <strong>{settings.ownerEmail}</strong> can set or change
                  the 4-digit unlock code.
                </div>
              )}
            </>
          ) : null}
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
