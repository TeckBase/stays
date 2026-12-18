"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatDisplayDate,
  localTodayUtc,
  makeUtcDate,
  parseFlexibleDate,
  sameUtcDate,
} from "@/lib/booking-format";

interface DatePickerProps {
  value: string;
  placeholder?: string;
  defaultFocusDate?: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function DatePicker({
  value,
  placeholder = "Select date",
  defaultFocusDate,
  onChange,
  ariaLabel,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 268,
  });

  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const today = useMemo(() => localTodayUtc(), []);
  const selectedDate = useMemo(
    () => parseFlexibleDate(value, today),
    [value, today],
  );

  const initialView = useMemo(() => {
    const base =
      selectedDate ??
      (defaultFocusDate ? parseFlexibleDate(defaultFocusDate, today) : null) ??
      today;
    return { year: base.getUTCFullYear(), month: base.getUTCMonth() };
  }, [selectedDate, defaultFocusDate, today]);

  const [view, setView] = useState(initialView);

  useEffect(() => {
    if (open) {
      setView(initialView);
    }
  }, [open, initialView]);

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  function openCalendar() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const popWidth = Math.min(
        Math.max(268, rect.width),
        window.innerWidth - 16,
      );
      const popHeight = 310;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow >= popHeight + 8
          ? rect.bottom + 4
          : Math.max(8, rect.top - popHeight - 4);
      const left = Math.min(
        Math.max(8, rect.left),
        window.innerWidth - popWidth - 8,
      );
      setPos({ top, left, width: popWidth });
    }
    setOpen(true);
  }

  function shiftMonth(delta: number) {
    setView((prev) => {
      const total = prev.year * 12 + prev.month + delta;
      return {
        year: Math.floor(total / 12),
        month: ((total % 12) + 12) % 12,
      };
    });
  }

  const days = useMemo(() => {
    const firstOfMonth = new Date(Date.UTC(view.year, view.month, 1));
    const startWeekday = firstOfMonth.getUTCDay();
    const gridStart = new Date(
      Date.UTC(view.year, view.month, 1 - startWeekday),
    );

    const cells: Array<{ date: Date; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getTime() + i * 86_400_000);
      cells.push({
        date: d,
        inMonth: d.getUTCMonth() === view.month,
      });
    }
    return cells;
  }, [view]);

  function pickDate(d: Date) {
    onChange(formatDisplayDate(d));
    setOpen(false);
  }

  return (
    <div className="date-picker-wrap" ref={triggerRef}>
      <div
        role="button"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-expanded={open}
        className={`date-picker-trigger${open ? " is-open" : ""}`}
        onClick={openCalendar}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openCalendar();
          }
        }}
      >
        <span className={value ? "date-picker-val" : "date-picker-placeholder"}>
          {value || placeholder}
        </span>
        <span className="date-picker-icons">
          {value && (
            <button
              type="button"
              className="date-clear-btn"
              aria-label={`Clear ${ariaLabel || "date"}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
            >
              ×
            </button>
          )}
          <svg
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            aria-hidden="true"
          >
            <rect
              x="2"
              y="3"
              width="12"
              height="11"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path d="M2 6.5H14" stroke="currentColor" strokeWidth="1.5" />
            <path d="M5 1.5V4" stroke="currentColor" strokeWidth="1.5" />
            <path d="M11 1.5V4" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </span>
      </div>

      {open && (
        <div
          ref={popoverRef}
          className="calendar-popover"
          style={{ top: pos.top, left: pos.left, width: pos.width }}
          role="dialog"
          aria-label="Calendar date selector"
        >
          <div className="calendar-header">
            <button
              type="button"
              className="calendar-nav-btn"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
            >
              ‹
            </button>
            <span className="calendar-title">
              {MONTH_NAMES[view.month]} {view.year}
            </span>
            <button
              type="button"
              className="calendar-nav-btn"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
            >
              ›
            </button>
          </div>

          <div className="calendar-weekdays">
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="calendar-grid">
            {days.map(({ date, inMonth }) => {
              const isToday = sameUtcDate(date, today);
              const isSelected = sameUtcDate(date, selectedDate);
              return (
                <button
                  key={date.toISOString()}
                  type="button"
                  className={`calendar-day${inMonth ? "" : " other-month"}${
                    isToday ? " is-today" : ""
                  }${isSelected ? " is-selected" : ""}`}
                  onClick={() =>
                    pickDate(
                      makeUtcDate(
                        date.getUTCFullYear(),
                        date.getUTCMonth() + 1,
                        date.getUTCDate(),
                      )!,
                    )
                  }
                >
                  {date.getUTCDate()}
                </button>
              );
            })}
          </div>

          <div className="calendar-footer">
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => pickDate(today)}
            >
              Today
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
