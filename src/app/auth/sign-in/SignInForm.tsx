"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInWithEmail } from "./actions";

interface SignInFormProps {
  initialNotice?: string;
  initialError?: string;
}

export function SignInForm({ initialNotice, initialError }: SignInFormProps) {
  const [state, formAction, isPending] = useActionState(signInWithEmail, null);
  const errorText = state?.error || initialError;

  return (
    <form action={formAction} className="auth-form">
      {initialNotice && !errorText && (
        <div className="auth-alert auth-alert-ok">{initialNotice}</div>
      )}
      {errorText && (
        <div className="auth-alert auth-alert-err">{errorText}</div>
      )}

      <div className="form-field">
        <label className="form-label" htmlFor="auth-email">
          Email Address
        </label>
        <input
          id="auth-email"
          name="email"
          type="email"
          className="input"
          required
          autoComplete="email"
          placeholder="team@sikkimtours.com"
          autoFocus
        />
      </div>

      <div className="form-field">
        <label className="form-label" htmlFor="auth-password">
          Password
        </label>
        <input
          id="auth-password"
          name="password"
          type="password"
          className="input"
          required
          autoComplete="current-password"
          placeholder="Enter password"
        />
      </div>

      <button
        type="submit"
        className="btn btn-primary auth-submit"
        disabled={isPending}
      >
        {isPending ? "Signing in…" : "Sign In"}
      </button>

      <div className="auth-links">
        <Link href="/auth/forgot-password" className="auth-link">
          Forgot / Set Password?
        </Link>
        <span className="auth-note">Invite-only workspace</span>
      </div>
    </form>
  );
}
