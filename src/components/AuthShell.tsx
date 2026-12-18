"use client";

import { useEffect, useState, type ReactNode } from "react";

interface AuthShellProps {
  subtitle: string;
  children: ReactNode;
}

export function AuthShell({ subtitle, children }: AuthShellProps) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("stays-theme");
      const next =
        saved === "light" || saved === "dark"
          ? saved
          : window.matchMedia?.("(prefers-color-scheme: light)").matches
            ? "light"
            : "dark";
      setTheme(next);
      document.documentElement.setAttribute("data-theme", next);
    } catch {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem("stays-theme", next);
    } catch {
      // ignore storage failure
    }
  };

  return (
    <main className="auth-shell">
      <div className="auth-card">
        <div className="auth-header">
          <div className="brand-group">
            <div className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
                <path
                  d="M4 20V9.5L12 4L20 9.5V20H14.5V13.5H9.5V20H4Z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <div>
              <h1 className="brand-title">Stays</h1>
              <div className="brand-subtitle">Sikkim Tours &amp; Hotels</div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={toggleTheme}
            title="Switch theme"
          >
            {theme === "dark" ? "☀ Light" : "☾ Dark"}
          </button>
        </div>

        <div className="auth-subtitle">{subtitle}</div>
        {children}
      </div>
    </main>
  );
}
