"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AuthShell } from "@/components/AuthShell";
import { authClient } from "@/lib/auth/client";

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const urlError = searchParams.get("error") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) {
      setError("Reset token is missing or expired. Request a new link.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);
    setError("");
    try {
      const result = (await authClient.resetPassword({
        newPassword: password,
        token,
      })) as { error?: { message?: string } } | undefined;

      if (result?.error) {
        setError(result.error.message || "Failed to reset password.");
      } else {
        router.push("/auth/sign-in?reset=1");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reset password.",
      );
    } finally {
      setPending(false);
    }
  };

  if (urlError || !token) {
    return (
      <div className="auth-form">
        <div className="auth-alert auth-alert-err">
          {urlError
            ? "This reset link is invalid or has expired."
            : "Missing reset token. Request a fresh password reset link."}
        </div>
        <Link
          href="/auth/forgot-password"
          className="btn btn-primary auth-submit"
        >
          Request New Reset Link
        </Link>
        <div className="auth-links">
          <Link href="/auth/sign-in" className="auth-link">
            ← Back to Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="auth-form">
      {error && <div className="auth-alert auth-alert-err">{error}</div>}
      <div className="form-field">
        <label className="form-label" htmlFor="new-password">
          New Password
        </label>
        <input
          id="new-password"
          type="password"
          className="input"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Minimum 8 characters"
          autoFocus
        />
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="confirm-password">
          Confirm Password
        </label>
        <input
          id="confirm-password"
          type="password"
          className="input"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Repeat new password"
        />
      </div>
      <button
        type="submit"
        className="btn btn-primary auth-submit"
        disabled={pending}
      >
        {pending ? "Updating password…" : "Update Password"}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell subtitle="Choose a new password for your account">
      <Suspense fallback={<div className="auth-note">Loading…</div>}>
        <ResetPasswordInner />
      </Suspense>
    </AuthShell>
  );
}
