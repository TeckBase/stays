"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthShell } from "@/components/AuthShell";
import { authClient } from "@/lib/auth/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Enter your account email address.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const redirectTo = `${window.location.origin}/auth/reset-password`;
      const result = (await authClient.requestPasswordReset({
        email: trimmed,
        redirectTo,
      })) as { error?: { message?: string } } | undefined;

      if (result?.error) {
        setError(result.error.message || "Could not send reset email.");
      } else {
        setSent(true);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send reset email.",
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthShell subtitle="Set or reset password for your team account">
      {sent ? (
        <div className="auth-form">
          <div className="auth-alert auth-alert-ok">
            If an account exists for <strong>{email.trim()}</strong>, a
            password reset link has been sent. Check your inbox and spam folder.
          </div>
          <Link href="/auth/sign-in" className="btn btn-primary auth-submit">
            Back to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="auth-form">
          {error && <div className="auth-alert auth-alert-err">{error}</div>}
          <div className="form-field">
            <label className="form-label" htmlFor="reset-email">
              Account Email
            </label>
            <input
              id="reset-email"
              type="email"
              className="input"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="team@sikkimtours.com"
              autoFocus
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary auth-submit"
            disabled={pending}
          >
            {pending ? "Sending link…" : "Send Reset Link"}
          </button>
          <div className="auth-links">
            <Link href="/auth/sign-in" className="auth-link">
              ← Back to Sign In
            </Link>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
