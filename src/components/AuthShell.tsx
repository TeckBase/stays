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
          <div className="auth-brand">
            <div className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
                <path
                  d="M4 19V7.5C4 6.12 5.12 5 6.5 5H17.5C18.88 5 20 6.12 20 7.5V19"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                />
                <path
                  d="M2.5 19H21.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                />
                <path
                  d="M8 10H11M13 10H16M8 14H11M13 14H16"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                />
              </svg>
            </div>
            <div>
              <h1 className="brand-title">Stays</h1>
              <p className="brand-sub">Sikkim Tours &amp; Hotels</p>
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
