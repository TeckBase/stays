"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeCounts,
  countActiveFilters,
  countMergeableBookings,
  defaultBookingFilters,
  formatTomorrowLabel,
  matchesAdvancedFilters,
  matchesFilter,
  matchesSearch,
  normalizeHotelKey,
  sortBookings,
} from "@/lib/booking-format";
import type {
  AdvanceFilter,
  Booking,
  BookingFilters,
  BookingInput,
  BookingStatus,
  BookingsPayload,
  DateRangeFilter,
  FilterKey,
  SavedHotel,
  SortOption,
  TomorrowRole,
} from "@/lib/types";
import { BookingModal } from "./BookingModal";
import { DatePicker } from "./DatePicker";
import { DeleteModal } from "./DeleteModal";
import { ExportModal } from "./ExportModal";
import { HotelsModal } from "./HotelsModal";
import { ImportModal } from "./ImportModal";
import { PublicPinModal } from "./PublicPinModal";
import { usePwaInstall } from "./PwaManager";
import { ShortcutsModal } from "./ShortcutsModal";
import { authClient } from "@/lib/auth/client";

interface StaysAppProps {
  initialData: BookingsPayload | null;
  userEmail?: string;
  userName?: string;
}

const STATUS_OPTIONS: Array<{
  code: BookingStatus;
  label: string;
  shortLabel: string;
}> = [
  { code: "pending", label: "Not Sent to Vendor", shortLabel: "Not Sent" },
  {
    code: "confirmation_pending",
    label: "Confirmation Pending",
    shortLabel: "Confirm Pending",
  },
  {
    code: "room_not_available",
    label: "Room Not Available",
    shortLabel: "No Room",
  },
  { code: "confirmed", label: "Confirmed", shortLabel: "Confirmed" },
  { code: "cancelled", label: "Cancelled", shortLabel: "Cancelled" },
];

const FILTER_TABS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "pending", label: "Not Sent" },
  { key: "confirmation_pending", label: "Confirm Pending" },
  { key: "room_not_available", label: "No Room" },
  { key: "confirmed", label: "Confirmed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "tomorrow_checkin", label: "Tmr Check-in" },
  { key: "tomorrow_checkout", label: "Tmr Check-out" },
];

function statusShortLabel(code: BookingStatus): string {
  return STATUS_OPTIONS.find((s) => s.code === code)?.shortLabel ?? "Not Sent";
}

function tomorrowShortText(role: TomorrowRole): string {
  if (role === "both") return "Tmr In & Out";
  if (role === "checkin") return "Tmr In";
  if (role === "checkout") return "Tmr Out";
  return "";
}

function tomorrowText(role: TomorrowRole): string {
  if (role === "both") return "Tomorrow: Check-in & Check-out";
  if (role === "checkin") return "Tomorrow: Check-in";
  if (role === "checkout") return "Tomorrow: Check-out";
  return "";
}

function mergeSavedHotel(
  list: SavedHotel[],
  hotel: SavedHotel | null | undefined,
): SavedHotel[] {
  if (!hotel) return list;
  const targetKey = normalizeHotelKey(hotel.propertyName);
  const filtered = list.filter(
    (h) => normalizeHotelKey(h.propertyName) !== targetKey,
  );
  return [hotel, ...filtered];
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through
    }
  }
  if (typeof document === "undefined") return false;
  const el = document.createElement("textarea");
  el.value = text;
  el.style.position = "fixed";
  el.style.opacity = "0";
  document.body.appendChild(el);
  el.focus();
  el.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(el);
  return ok;
}

export function StaysApp({
  initialData,
  userEmail,
  userName,
}: StaysAppProps) {
  const [bookings, setBookings] = useState<Booking[]>(
    initialData?.bookings ?? [],
  );
  const [savedHotels, setSavedHotels] = useState<SavedHotel[]>(
    initialData?.savedHotels ?? [],
  );
  const [tomorrowLabel, setTomorrowLabel] = useState(
    initialData?.tomorrowLabel ?? formatTomorrowLabel(),
  );
  const [loading, setLoading] = useState(!initialData);
  const [loadError, setLoadError] = useState("");

  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useState<BookingFilters>(defaultBookingFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(
    initialData?.bookings.find((b) => !b.isArchived)?.id ??
      initialData?.bookings[0]?.id ??
      "",
  );

  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(
    null,
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const menuRef = useRef<HTMLDivElement>(null);
  const tagDropdownRef = useRef<HTMLDivElement>(null);

  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [menuOpen, setMenuOpen] = useState(false);
  const [tagDropdownOpen, setTagDropdownOpen] = useState(false);
  const { canInstall, promptInstall } = usePwaInstall();

  const [bookingModal, setBookingModal] = useState<{
    open: boolean;
    editingId: string;
    initialData: Partial<BookingInput> | null;
  }>({ open: false, editingId: "", initialData: null });
  const [bookingServerError, setBookingServerError] = useState("");
  const [savingBooking, setSavingBooking] = useState(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [hotelsOpen, setHotelsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [publicPinOpen, setPublicPinOpen] = useState(false);
  const [statusConfirm, setStatusConfirm] = useState<{
    booking: Booking;
    nextStatus: BookingStatus;
  } | null>(null);

  const counts = useMemo(() => computeCounts(bookings), [bookings]);
  const mergeableCount = useMemo(
    () => countMergeableBookings(bookings),
    [bookings],
  );
  const activeFilterCount = useMemo(
    () => countActiveFilters(filters),
    [filters],
  );

  const activeBookings = useMemo(
    () => bookings.filter((b) => !b.isArchived),
    [bookings],
  );

  const scopedBookingsForOptions = useMemo(
    () =>
      activeFilter === "archive"
        ? bookings.filter((b) => b.isArchived)
        : activeBookings,
    [activeFilter, activeBookings, bookings],
  );

  const cityOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of scopedBookingsForOptions) {
      const c = b.city.trim();
      if (c && !map.has(c.toLowerCase())) map.set(c.toLowerCase(), c);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [scopedBookingsForOptions]);

  const propertyOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of scopedBookingsForOptions) {
      const p = b.propertyName.trim();
      if (p && !map.has(p.toLowerCase())) map.set(p.toLowerCase(), p);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [scopedBookingsForOptions]);

  const mealPlanOptions = useMemo(() => {
    const map = new Map<string, string>([
      ["ep", "EP"],
      ["cp", "CP"],
      ["map", "MAP"],
      ["ap", "AP"],
    ]);
    for (const b of scopedBookingsForOptions) {
      const m = b.mealPlan.trim();
      if (m && !map.has(m.toLowerCase())) map.set(m.toLowerCase(), m);
    }
    return Array.from(map.values());
  }, [scopedBookingsForOptions]);

  const showToast = useCallback((text: string, error = false) => {
    setToast({ text, error });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 2400);
  }, []);

  useEffect(() => {
    const stored =
      typeof window !== "undefined"
        ? window.localStorage.getItem("stays-theme")
        : null;
    const preferred: "dark" | "light" =
      stored === "light" || stored === "dark"
        ? stored
        : typeof window !== "undefined" &&
            window.matchMedia?.("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark";
    setTheme(preferred);
    document.documentElement.setAttribute("data-theme", preferred);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      window.localStorage.setItem("stays-theme", next);
      return next;
    });
  }, []);

  const handleSignOut = useCallback(async () => {
    setMenuOpen(false);
    try {
      await authClient.signOut();
    } catch {
      // ignore sign-out network failure and redirect cleanly
    }
    window.location.assign("/auth/sign-in");
  }, []);

  const fetchData = useCallback(async (preferredSelectId?: string) => {
    try {
      setLoadError("");
      const res = await fetch("/api/bookings", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        window.location.assign("/auth/sign-in");
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as BookingsPayload;
      setBookings(data.bookings);
      setSavedHotels(data.savedHotels);
      setTomorrowLabel(data.tomorrowLabel);
      if (preferredSelectId) setSelectedId(preferredSelectId);
    } catch (err) {
      console.error(err);
      setLoadError("Could not connect to the Stays database.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialData) {
      fetchData();
    }
  }, [initialData, fetchData]);

  const filteredBookings = useMemo(() => {
    const matched = bookings.filter(
      (b) =>
        matchesFilter(b, activeFilter) &&
        matchesSearch(b, searchQuery) &&
        matchesAdvancedFilters(b, filters),
    );
    return sortBookings(matched, filters.sort);
  }, [bookings, activeFilter, searchQuery, filters]);

  useEffect(() => {
    if (filteredBookings.length === 0) {
      if (selectedId) setSelectedId("");
      return;
    }
    if (!filteredBookings.some((b) => b.id === selectedId)) {
      setSelectedId(filteredBookings[0].id);
    }
  }, [filteredBookings, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    rowRefs.current.get(selectedId)?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  const selectedBooking = useMemo(
    () => filteredBookings.find((b) => b.id === selectedId) ?? null,
    [filteredBookings, selectedId],
  );

  const anyModalOpen =
    bookingModal.open ||
    importOpen ||
    exportOpen ||
    hotelsOpen ||
    deleteOpen ||
    helpOpen ||
    Boolean(statusConfirm);

  const openNewBooking = useCallback(
    (prefill: Partial<BookingInput> | null = null) => {
      setBookingServerError("");
      setBookingModal({ open: true, editingId: "", initialData: prefill });
    },
    [],
  );

  const openEditBooking = useCallback((booking: Booking) => {
    setBookingServerError("");
    setBookingModal({
      open: true,
      editingId: booking.id,
      initialData: {
        guestName: booking.guestName,
        propertyName: booking.propertyName,
        city: booking.city,
        mealPlan: booking.mealPlan,
        totalPax: booking.totalPax,
        totalAdults: booking.totalAdults,
        totalChildren: booking.totalChildren,
        totalNights: booking.totalNights,
        roomRequirement: booking.roomRequirement,
        roomType: booking.roomType,
        checkInDate: booking.checkInDate,
        checkOutDate: booking.checkOutDate,
        reCheckInDate: booking.reCheckInDate,
        reCheckOutDate: booking.reCheckOutDate,
        status: booking.status,
        rate: booking.rate,
        advanceRequired: booking.advanceRequired,
        advanceAmount: booking.advanceAmount,
        advancePaid: booking.advancePaid,
        notes: booking.notes,
      },
    });
  }, []);

  const handleSaveBooking = useCallback(
    async (data: BookingInput, editingId: string) => {
      setSavingBooking(true);
      setBookingServerError("");
      try {
        const res = await fetch(
          editingId ? `/api/bookings/${editingId}` : "/api/bookings",
          {
            method: editingId ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          },
        );
        const body = (await res.json()) as {
          booking?: Booking;
          savedHotel?: SavedHotel | null;
          merged?: boolean;
          error?: string;
        };
        if (!res.ok || !body.booking) {
          const msg = body.error || "Could not save booking";
          setBookingServerError(msg);
          showToast(msg, true);
          return;
        }
        const { booking, savedHotel, merged } = body;

        setBookings((prev) => [
          booking,
          ...prev.filter((b) => b.id !== booking.id),
        ]);
        setSavedHotels((prev) => mergeSavedHotel(prev, savedHotel));
        setSelectedId(booking.id);
        setBookingModal({ open: false, editingId: "", initialData: null });

        if (
          !matchesFilter(booking, activeFilter) ||
          !matchesSearch(booking, searchQuery)
        ) {
          setActiveFilter(booking.isArchived ? "archive" : "all");
          setSearchQuery("");
        }
        showToast(
          merged
            ? "Merged into existing Re Check-in booking"
            : booking.isArchived
              ? "Booking saved to Archive (past dates)"
              : "Booking saved",
        );
      } catch {
        setBookingServerError("Could not save booking");
        showToast("Could not save booking", true);
      } finally {
        setSavingBooking(false);
      }
    },
    [activeFilter, searchQuery, showToast],
  );

  const applyStatusChange = useCallback(
    async (booking: Booking, status: BookingStatus) => {
      if (booking.status === status) return;
      const previous = booking;
      setBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? { ...b, status } : b)),
      );
      try {
        const res = await fetch(`/api/bookings/${booking.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        if (!res.ok) throw new Error("Update failed");
        const { booking: updated } = (await res.json()) as { booking: Booking };
        setBookings((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b)),
        );
        showToast("Status updated");
      } catch {
        setBookings((prev) =>
          prev.map((b) => (b.id === previous.id ? previous : b)),
        );
        showToast("Could not update status", true);
      }
    },
    [showToast],
  );

  const handleStatusChange = useCallback(
    (booking: Booking, status: BookingStatus) => {
      if (booking.status === status) return;
      if (booking.status === "confirmed" && status !== "confirmed") {
        setStatusConfirm({ booking, nextStatus: status });
        return;
      }
      applyStatusChange(booking, status);
    },
    [applyStatusChange],
  );

  const handleAdvancePaidToggle = useCallback(
    async (booking: Booking) => {
      const nextPaid = !booking.advancePaid;
      const previous = booking;
      setBookings((prev) =>
        prev.map((b) =>
          b.id === booking.id
            ? {
                ...b,
                advancePaid: nextPaid,
                advanceRequired: nextPaid ? true : b.advanceRequired,
              }
            : b,
        ),
      );
      try {
        const res = await fetch(`/api/bookings/${booking.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ advancePaid: nextPaid }),
        });
        if (!res.ok) throw new Error("Update failed");
        const { booking: updated } = (await res.json()) as { booking: Booking };
        setBookings((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b)),
        );
        showToast(nextPaid ? "Marked advance paid" : "Marked advance unpaid");
      } catch {
        setBookings((prev) =>
          prev.map((b) => (b.id === previous.id ? previous : b)),
        );
        showToast("Could not update advance status", true);
      }
    },
    [showToast],
  );

  const handleDeleteConfirm = useCallback(async () => {
    if (!selectedBooking) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/bookings/${selectedBooking.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed");
      setBookings((prev) => prev.filter((b) => b.id !== selectedBooking.id));
      setDeleteOpen(false);
      setMobileDetailOpen(false);
      showToast("Booking deleted");
    } catch {
      showToast("Could not delete booking", true);
    } finally {
      setDeleting(false);
    }
  }, [selectedBooking, showToast]);

  const handleImportText = useCallback(
    async (text: string) => {
      setImporting(true);
      try {
        const res = await fetch("/api/bookings/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        const body = (await res.json()) as {
          booking?: Booking;
          savedHotel?: SavedHotel | null;
          merged?: boolean;
          code?: string;
          error?: string;
        };
        if (!res.ok) {
          showToast(
            body.code === "import_empty"
              ? "Could not read fields from pasted text"
              : body.error || "Could not import booking",
            true,
          );
          return;
        }
        const imported = body.booking!;
        setBookings((prev) => [
          imported,
          ...prev.filter((b) => b.id !== imported.id),
        ]);
        setSavedHotels((prev) => mergeSavedHotel(prev, body.savedHotel));
        setSelectedId(imported.id);
        setImportOpen(false);

        if (
          !matchesFilter(imported, activeFilter) ||
          !matchesSearch(imported, searchQuery)
        ) {
          setActiveFilter(imported.isArchived ? "archive" : "all");
          setSearchQuery("");
        }
        showToast(
          body.merged
            ? "Merged into existing Re Check-in booking"
            : imported.isArchived
              ? "Imported to Archive (past dates)"
              : "Imported booking",
        );
      } catch {
        showToast("Could not import booking", true);
      } finally {
        setImporting(false);
      }
    },
    [activeFilter, searchQuery, showToast],
  );

  const handleImportSheetRows = useCallback(
    async (rows: BookingInput[], mergeReCheckIn: boolean) => {
      setImporting(true);
      try {
        const res = await fetch("/api/bookings/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rows, mergeReCheckIn }),
        });
        const body = (await res.json()) as {
          bookings?: Booking[];
          savedHotels?: SavedHotel[];
          importedCount?: number;
          mergedCount?: number;
          skippedDuplicates?: number;
        };
        if (!res.ok || !body.bookings) {
          showToast("Could not import sheet rows", true);
          return;
        }
        const touchedIds = new Set(body.bookings.map((b) => b.id));
        setBookings((prev) => [
          ...body.bookings!,
          ...prev.filter((b) => !touchedIds.has(b.id)),
        ]);
        setSavedHotels((prev) => {
          let next = prev;
          for (const h of body.savedHotels ?? []) {
            next = mergeSavedHotel(next, h);
          }
          return next;
        });
        if (body.bookings[0]) setSelectedId(body.bookings[0].id);
        setImportOpen(false);
        setActiveFilter(
          body.bookings.length > 0 && body.bookings.every((b) => b.isArchived)
            ? "archive"
            : "all",
        );
        setSearchQuery("");
        const parts: string[] = [];
        if (body.mergedCount) parts.push(`${body.mergedCount} merged`);
        if (body.skippedDuplicates) {
          parts.push(`${body.skippedDuplicates} duplicates blocked`);
        }
        showToast(
          parts.length > 0
            ? `Imported ${body.bookings.length} bookings (${parts.join(", ")})`
            : `Imported ${body.bookings.length} bookings`,
        );
      } catch {
        showToast("Could not import sheet rows", true);
      } finally {
        setImporting(false);
      }
    },
    [showToast],
  );

  const handleMergeReCheckIns = useCallback(async () => {
    try {
      const res = await fetch("/api/bookings/merge", { method: "POST" });
      if (!res.ok) throw new Error("Merge failed");
      const { payload, mergedCount } = (await res.json()) as {
        payload: BookingsPayload;
        mergedCount: number;
      };
      setBookings(payload.bookings);
      setSavedHotels(payload.savedHotels);
      setTomorrowLabel(payload.tomorrowLabel);
      showToast(
        mergedCount > 0
          ? `Merged ${mergedCount} re-check-in ${
              mergedCount === 1 ? "booking" : "bookings"
            }`
          : "No re-check-in duplicates to merge",
      );
    } catch {
      showToast("Could not merge re-check-in bookings", true);
    }
  }, [showToast]);

  const handleCopySheet = useCallback(
    async (tsv: string, count: number) => {
      const ok = await copyToClipboard(tsv);
      showToast(
        ok
          ? `Copied ${count} ${count === 1 ? "row" : "rows"} for Sheets`
          : "Could not access clipboard",
        !ok,
      );
    },
    [showToast],
  );

  const handleImportStaysJson = useCallback(
    async (staysJson: unknown) => {
      setImporting(true);
      try {
        const res = await fetch("/api/bookings/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ staysJson }),
        });
        if (!res.ok) throw new Error("Import failed");
        const result = (await res.json()) as {
          importedBookings: number;
          importedHotels: number;
        };
        setImportOpen(false);
        setActiveFilter("all");
        setSearchQuery("");
        await fetchData();
        showToast(
          `Imported ${result.importedBookings} bookings & ${result.importedHotels} hotels`,
        );
      } catch {
        showToast("Could not import stays.json", true);
      } finally {
        setImporting(false);
      }
    },
    [fetchData, showToast],
  );

  const handleCopyQuery = useCallback(
    async (booking: Booking) => {
      const ok = await copyToClipboard(booking.formattedQuery);
      showToast(
        ok ? "Copied WhatsApp query" : "Could not access clipboard",
        !ok,
      );
    },
    [showToast],
  );

  const handleRemoveHotel = useCallback(
    async (propertyName: string) => {
      try {
        const res = await fetch(
          `/api/hotels?propertyName=${encodeURIComponent(propertyName)}`,
          { method: "DELETE" },
        );
        if (!res.ok) throw new Error("Delete failed");
        const targetKey = normalizeHotelKey(propertyName);
        setSavedHotels((prev) =>
          prev.filter((h) => normalizeHotelKey(h.propertyName) !== targetKey),
        );
      } catch {
        showToast("Could not remove hotel", true);
      }
    },
    [showToast],
  );

  const handleMergeHotels = useCallback(
    async (sourceNames: string[], targetName: string) => {
      try {
        const res = await fetch("/api/hotels/merge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sourceNames, targetName }),
        });
        if (!res.ok) throw new Error("Merge failed");
        const { payload, mergedHotelsCount } = (await res.json()) as {
          payload: BookingsPayload;
          mergedHotelsCount: number;
        };
        setBookings(payload.bookings);
        setSavedHotels(payload.savedHotels);
        setTomorrowLabel(payload.tomorrowLabel);
        showToast(
          `Merged ${mergedHotelsCount} hotels into "${targetName}"`,
        );
      } catch {
        showToast("Could not merge hotels", true);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (!menuOpen && !tagDropdownOpen) return;

    function onMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (menuOpen && !menuRef.current?.contains(target)) {
        setMenuOpen(false);
      }
      if (tagDropdownOpen && !tagDropdownRef.current?.contains(target)) {
        setTagDropdownOpen(false);
      }
    }

    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [menuOpen, tagDropdownOpen]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (statusConfirm) return setStatusConfirm(null);
        if (menuOpen) return setMenuOpen(false);
        if (tagDropdownOpen) return setTagDropdownOpen(false);
        if (helpOpen) return setHelpOpen(false);
        if (deleteOpen) return setDeleteOpen(false);
        if (hotelsOpen) return setHotelsOpen(false);
        if (exportOpen) return setExportOpen(false);
        if (importOpen) return setImportOpen(false);
        if (bookingModal.open) {
          return setBookingModal({
            open: false,
            editingId: "",
            initialData: null,
          });
        }
        if (document.activeElement === searchRef.current) {
          if (searchQuery) setSearchQuery("");
          else searchRef.current?.blur();
        }
        return;
      }

      if (isTextInput) return;

      if (e.key === "?") {
        e.preventDefault();
        setHelpOpen((prev) => !prev);
        return;
      }

      if (anyModalOpen || e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === "n") {
        e.preventDefault();
        openNewBooking(null);
      } else if (key === "i") {
        e.preventDefault();
        setImportOpen(true);
      } else if (key === "h") {
        e.preventDefault();
        setHotelsOpen(true);
      } else if (key === "f") {
        e.preventDefault();
        setFiltersOpen((prev) => !prev);
      } else if (key === "e" && selectedBooking) {
        e.preventDefault();
        openEditBooking(selectedBooking);
      } else if (key === "c" && selectedBooking) {
        e.preventDefault();
        handleCopyQuery(selectedBooking);
      } else if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Delete" && selectedBooking) {
        e.preventDefault();
        setDeleteOpen(true);
      } else if (
        e.key === "ArrowUp" ||
        e.key === "ArrowDown" ||
        key === "j" ||
        key === "k"
      ) {
        if (filteredBookings.length === 0) return;
        e.preventDefault();
        const curIdx = filteredBookings.findIndex((b) => b.id === selectedId);
        const delta = e.key === "ArrowUp" || key === "k" ? -1 : 1;
        const nextIdx =
          curIdx < 0
            ? 0
            : Math.max(0, Math.min(filteredBookings.length - 1, curIdx + delta));
        setSelectedId(filteredBookings[nextIdx].id);
      } else if (["1", "2", "3", "4", "5", "6", "7", "8"].includes(e.key)) {
        e.preventDefault();
        const tab = FILTER_TABS[Number(e.key) - 1];
        if (tab) setActiveFilter(tab.key);
      } else if (e.key === "9") {
        e.preventDefault();
        setActiveFilter("archive");
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    anyModalOpen,
    bookingModal.open,
    deleteOpen,
    exportOpen,
    filteredBookings,
    handleCopyQuery,
    helpOpen,
    hotelsOpen,
    importOpen,
    menuOpen,
    openEditBooking,
    openNewBooking,
    searchQuery,
    selectedBooking,
    selectedId,
    statusConfirm,
    tagDropdownOpen,
  ]);

  const activeTagTab =
    FILTER_TABS.find((t) => t.key === activeFilter) ?? FILTER_TABS[0];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-bar">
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
              <div className="brand-subtitle">Sikkim Tours & Hotels</div>
            </div>
          </div>

          <div className="more-menu-wrap" ref={menuRef}>
            <button
              type="button"
              className={`btn btn-icon${menuOpen ? " btn-filter-active" : ""}`}
              aria-label="More options"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => {
                setTagDropdownOpen(false);
                setMenuOpen((v) => !v);
              }}
              title="Menu (Import, Export, Hotels, Theme, Help)"
            >
              <svg
                viewBox="0 0 16 16"
                width="16"
                height="16"
                fill="currentColor"
                aria-hidden="true"
              >
                <rect x="6.5" y="2" width="3" height="3" />
                <rect x="6.5" y="6.5" width="3" height="3" />
                <rect x="6.5" y="11" width="3" height="3" />
              </svg>
            </button>

            {menuOpen && (
              <div className="pixel-menu top-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="pixel-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setImportOpen(true);
                  }}
                >
                  <span>Import</span>
                  <span className="menu-shortcut">I</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="pixel-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setExportOpen(true);
                  }}
                >
                  <span>Export</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="pixel-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setHotelsOpen(true);
                  }}
                >
                  <span>Hotels</span>
                  <span className="filter-count">{savedHotels.length}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="pixel-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setPublicPinOpen(true);
                  }}
                >
                  <span>Salesman Link &amp; PIN</span>
                  <span className="menu-shortcut">PIN</span>
                </button>
                {canInstall && (
                  <button
                    type="button"
                    role="menuitem"
                    className="pixel-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      promptInstall();
                    }}
                  >
                    <span>Install App</span>
                    <span className="menu-shortcut">PWA</span>
                  </button>
                )}
                <div className="pixel-menu-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="pixel-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    toggleTheme();
                  }}
                >
                  <span>{theme === "dark" ? "Light Theme" : "Dark Theme"}</span>
                  <span className="menu-shortcut">
                    {theme === "dark" ? "☀" : "☾"}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="pixel-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setHelpOpen(true);
                  }}
                >
                  <span>Help &amp; Shortcuts</span>
                  <span className="menu-shortcut">?</span>
                </button>
                <div className="pixel-menu-divider" />
                {userEmail && (
                  <div className="menu-user-info" title={userEmail}>
                    <span className="menu-user-label">
                      {userName || "Signed in"}
                    </span>
                    <span className="menu-user-email">{userEmail}</span>
                  </div>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className="pixel-menu-item pixel-menu-item-danger"
                  onClick={handleSignOut}
                >
                  <span>Sign Out</span>
                  <span className="menu-shortcut">↪</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="search-wrap">
          <svg
            className="search-icon"
            viewBox="0 0 20 20"
            width="15"
            height="15"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="8.5"
              cy="8.5"
              r="5.5"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M12.8 12.8L17 17"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <input
            ref={searchRef}
            type="text"
            className="search-input"
            placeholder="Search guest, hotel, city, or notes (/)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
            >
              ×
            </button>
          )}
        </div>
      </header>

      <nav className="filterbar" aria-label="Booking status filters">
        <div className="filterbar-row">
          <div className="desktop-tag-pills" role="tablist">
            {FILTER_TABS.map((tab) => {
              const count = counts[tab.key];
              const active = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`filter-pill${active ? " active" : ""}${
                    count === 0 && !active ? " muted" : ""
                  }`}
                  onClick={() => setActiveFilter(tab.key)}
                  title={
                    tab.key === "pending"
                      ? "Queries not sent to vendor yet"
                      : tab.key === "tomorrow_checkin" && tomorrowLabel
                        ? `Check-ins scheduled for ${tomorrowLabel}`
                        : tab.key === "tomorrow_checkout" && tomorrowLabel
                          ? `Check-outs scheduled for ${tomorrowLabel}`
                          : undefined
                  }
                >
                  {tab.key !== "all" && (
                    <span className={`status-dot dot-${tab.key}`} />
                  )}
                  <span>{tab.label}</span>
                  <span className="filter-count">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="filterbar-group">
            <div className="tag-dropdown-wrap mobile-only-tag-dropdown" ref={tagDropdownRef}>
              <button
                type="button"
                className={`filter-pill tag-dropdown-trigger${
                  activeFilter !== "archive" ? " active" : ""
                }`}
                aria-expanded={tagDropdownOpen}
                aria-haspopup="listbox"
                onClick={() => {
                  setMenuOpen(false);
                  setTagDropdownOpen((v) => !v);
                }}
              >
                {activeFilter !== "archive" && activeTagTab.key !== "all" && (
                  <span className={`status-dot dot-${activeTagTab.key}`} />
                )}
                <span>
                  {activeFilter === "archive" ? "Tags" : activeTagTab.label}
                </span>
                {activeFilter !== "archive" && (
                  <span className="filter-count">
                    {counts[activeTagTab.key]}
                  </span>
                )}
                <span className="dropdown-caret" aria-hidden="true">
                  ▾
                </span>
              </button>

              {tagDropdownOpen && (
                <div
                  className="pixel-menu tag-dropdown-menu"
                  role="listbox"
                  aria-label="Select booking tag view"
                >
                  {FILTER_TABS.map((tab) => {
                    const count = counts[tab.key];
                    const selected = activeFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`pixel-menu-item${selected ? " selected" : ""}`}
                        onClick={() => {
                          setActiveFilter(tab.key);
                          setTagDropdownOpen(false);
                        }}
                      >
                        <span className="tag-option-left">
                          {tab.key !== "all" ? (
                            <span className={`status-dot dot-${tab.key}`} />
                          ) : (
                            <span className="status-dot dot-all" />
                          )}
                          <span>{tab.label}</span>
                        </span>
                        <span className="filter-count">{count}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              role="tab"
              aria-selected={activeFilter === "archive"}
              className={`filter-pill${
                activeFilter === "archive" ? " active" : ""
              }${counts.archive === 0 && activeFilter !== "archive" ? " muted" : ""}`}
              onClick={() => {
                setTagDropdownOpen(false);
                setActiveFilter((prev) =>
                  prev === "archive" ? "all" : "archive",
                );
              }}
              title="Past bookings automatically hidden from All (9)"
            >
              <span className="status-dot dot-archive" />
              <span>Archive</span>
              <span className="filter-count">{counts.archive}</span>
            </button>

            <button
              type="button"
              className={`btn btn-sm${
                filtersOpen || activeFilterCount > 0 ? " btn-filter-active" : ""
              }`}
              onClick={() => {
                setTagDropdownOpen(false);
                setFiltersOpen((v) => !v);
              }}
              aria-expanded={filtersOpen}
              title="Toggle filters (F)"
            >
              <svg
                viewBox="0 0 16 16"
                width="13"
                height="13"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2 3.5H14L9.5 8.5V12.5L6.5 13.5V8.5L2 3.5Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="btn-count">{activeFilterCount}</span>
              )}
            </button>

            {activeFilterCount > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setFilters(defaultBookingFilters())}
              >
                Clear
              </button>
            )}

            {mergeableCount > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-filter-active"
                onClick={handleMergeReCheckIns}
                title="Merge same guest & hotel stays into Re Check-in Date"
              >
                Merge Re Check-ins{" "}
                <span className="btn-count">{mergeableCount}</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-sm btn-primary desktop-new-btn"
              onClick={() => openNewBooking(null)}
              title="New Booking (N)"
            >
              + New
            </button>
          </div>
        </div>

        {filtersOpen && (
          <div className="advanced-filterbar" aria-label="Additional filters">
            <label className="adv-filter-field">
              <span className="adv-filter-label">City</span>
              <select
                className="select select-sm"
                value={filters.city}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, city: e.target.value }))
                }
              >
                <option value="">All Cities</option>
                {cityOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="adv-filter-field">
              <span className="adv-filter-label">Hotel</span>
              <select
                className="select select-sm"
                value={filters.propertyName}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, propertyName: e.target.value }))
                }
              >
                <option value="">All Hotels</option>
                {propertyOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label className="adv-filter-field">
              <span className="adv-filter-label">Advance</span>
              <select
                className="select select-sm"
                value={filters.advance}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    advance: e.target.value as AdvanceFilter,
                  }))
                }
              >
                <option value="all">All Payments</option>
                <option value="pending">Advance Pending</option>
                <option value="paid">Advance Paid</option>
                <option value="none">No Advance</option>
              </select>
            </label>

            <label className="adv-filter-field">
              <span className="adv-filter-label">Meal</span>
              <select
                className="select select-sm"
                value={filters.mealPlan}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, mealPlan: e.target.value }))
                }
              >
                <option value="">All Meals</option>
                {mealPlanOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            <label className="adv-filter-field">
              <span className="adv-filter-label">Check-in</span>
              <select
                className="select select-sm"
                value={filters.dateRange}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    dateRange: e.target.value as DateRangeFilter,
                  }))
                }
              >
                <option value="any">Any Date</option>
                <option value="today">Today</option>
                <option value="next_7_days">Next 7 Days</option>
                <option value="this_month">This Month</option>
                <option value="custom">Custom Range</option>
              </select>
            </label>

            {filters.dateRange === "custom" && (
              <>
                <div className="adv-filter-field">
                  <span className="adv-filter-label">From</span>
                  <DatePicker
                    ariaLabel="Check-in From"
                    placeholder="From date"
                    value={filters.dateFrom}
                    onChange={(val) =>
                      setFilters((p) => ({ ...p, dateFrom: val }))
                    }
                  />
                </div>
                <div className="adv-filter-field">
                  <span className="adv-filter-label">To</span>
                  <DatePicker
                    ariaLabel="Check-in To"
                    placeholder="To date"
                    value={filters.dateTo}
                    defaultFocusDate={filters.dateFrom}
                    onChange={(val) =>
                      setFilters((p) => ({ ...p, dateTo: val }))
                    }
                  />
                </div>
              </>
            )}

            <label className="adv-filter-field">
              <span className="adv-filter-label">Sort</span>
              <select
                className="select select-sm"
                value={filters.sort}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    sort: e.target.value as SortOption,
                  }))
                }
              >
                <option value="updated_desc">Recently Updated</option>
                <option value="checkin_asc">Check-in (Soonest)</option>
                <option value="checkin_desc">Check-in (Latest)</option>
                <option value="guest_asc">Guest Name (A–Z)</option>
              </select>
            </label>
          </div>
        )}
      </nav>

      <main
        className={`workspace${
          mobileDetailOpen && selectedBooking ? " mobile-detail-active" : ""
        }`}
      >
        <section className="list-pane" aria-label="Booking list">
          {loading ? (
            <div className="empty-state">Loading bookings...</div>
          ) : loadError ? (
            <div className="empty-state">
              <div>{loadError}</div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => fetchData()}
              >
                Retry
              </button>
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="empty-state">
              <div>
                {searchQuery || activeFilter !== "all" || activeFilterCount > 0
                  ? "No bookings match this view."
                  : "No bookings yet."}
              </div>
              {searchQuery || activeFilter !== "all" || activeFilterCount > 0 ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setActiveFilter("all");
                    setSearchQuery("");
                    setFilters(defaultBookingFilters());
                  }}
                >
                  Reset Filters
                </button>
              ) : (
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openNewBooking(null)}
                  >
                    New Booking (N)
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setImportOpen(true)}
                  >
                    Import (I)
                  </button>
                </div>
              )}
            </div>
          ) : (
            filteredBookings.map((b) => {
              const selected = b.id === selectedId;
              const propertyLine =
                [b.propertyName, b.city].filter(Boolean).join(" · ") ||
                "No hotel selected";
              const dateLine =
                b.checkInDate || b.checkOutDate
                  ? `${b.checkInDate || "?"} → ${b.checkOutDate || "?"}`
                  : "Dates not set";

              return (
                <button
                  key={b.id}
                  ref={(el) => {
                    if (el) rowRefs.current.set(b.id, el);
                    else rowRefs.current.delete(b.id);
                  }}
                  type="button"
                  className={`booking-row${selected ? " selected" : ""}`}
                  onClick={() => {
                    setSelectedId(b.id);
                    setMobileDetailOpen(true);
                  }}
                  onDoubleClick={() => {
                    setSelectedId(b.id);
                    openEditBooking(b);
                  }}
                >
                  <div className="booking-row-top">
                    <span className="booking-guest">
                      {b.guestName || "Unnamed guest"}
                    </span>
                    <span className={`badge badge-${b.status}`}>
                      {statusShortLabel(b.status)}
                    </span>
                  </div>

                  <div className="booking-sub">{propertyLine}</div>

                  <div className="booking-row-bottom">
                    <span className="booking-dates">
                      {dateLine}
                      {b.totalNights ? ` · ${b.totalNights}N` : ""}
                    </span>
                    <span className="booking-meta-right">
                      {b.isArchived && (
                        <span className="badge badge-muted">Past</span>
                      )}
                      {b.tomorrowRole && (
                        <span
                          className={`badge ${
                            b.tomorrowRole === "checkout"
                              ? "badge-tomorrow-out"
                              : "badge-tomorrow"
                          }`}
                        >
                          {tomorrowShortText(b.tomorrowRole)}
                        </span>
                      )}
                      {b.advanceRequired && (
                        <span
                          className={`adv-dot ${b.advancePaid ? "paid" : "due"}`}
                          title={
                            b.advancePaid ? "Advance Paid" : "Advance Pending"
                          }
                        />
                      )}
                      {b.rate && <span className="booking-rate">{b.rate}</span>}
                    </span>
                  </div>

                  {(b.reCheckInDate || b.reCheckOutDate) && (
                    <div className="booking-recheckin">
                      Re Check-in: {b.reCheckInDate || "?"} →{" "}
                      {b.reCheckOutDate || "?"}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </section>

        <section className="detail-pane" aria-label="Booking details">
          {!selectedBooking ? (
            <div className="empty-state">
              <div style={{ fontSize: 16 }}>
                Select a booking or create a new one
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openNewBooking(null)}
                >
                  New Booking (N)
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setImportOpen(true)}
                >
                  Import Query (I)
                </button>
              </div>
            </div>
          ) : (
            <div className="detail-inner">
              <div className="mobile-back-bar">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setMobileDetailOpen(false)}
                >
                  ← Back to Bookings
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => handleCopyQuery(selectedBooking)}
                >
                  Copy Query
                </button>
              </div>
              <div className="detail-header">
                <div style={{ minWidth: 0 }}>
                  <div className="detail-title-row">
                    <h2 className="detail-guest">
                      {selectedBooking.guestName || "Unnamed guest"}
                    </h2>
                    {selectedBooking.isArchived && (
                      <span className="badge badge-muted">Archived · Past</span>
                    )}
                    {selectedBooking.tomorrowRole && (
                      <span className="badge badge-tomorrow">
                        {tomorrowText(selectedBooking.tomorrowRole)}
                      </span>
                    )}
                  </div>
                  <div className="detail-property">
                    {[selectedBooking.propertyName, selectedBooking.city]
                      .filter(Boolean)
                      .join(" · ") || "No hotel selected"}
                  </div>
                </div>

                <div className="detail-actions">
                  <a
                    className="btn btn-primary"
                    href={`https://wa.me/?text=${encodeURIComponent(
                      selectedBooking.formattedQuery,
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textDecoration: "none" }}
                  >
                    WhatsApp
                  </a>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleCopyQuery(selectedBooking)}
                  >
                    Copy Query (C)
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => openEditBooking(selectedBooking)}
                  >
                    Edit (E)
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => setDeleteOpen(true)}
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div className="status-segmented" role="group" aria-label="Status">
                {STATUS_OPTIONS.map((opt) => {
                  const active = selectedBooking.status === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      className={`status-seg-btn${
                        active ? ` active active-${opt.code}` : ""
                      }`}
                      onClick={() =>
                        handleStatusChange(selectedBooking, opt.code)
                      }
                    >
                      <span className={`status-dot dot-${opt.code}`} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="card">
                <div className="card-header-bar">
                  <h3 className="card-title">Stay &amp; Room Details</h3>
                </div>
                <div className="detail-grid">
                  <div>
                    <div className="field-label">Check-in / Check-out</div>
                    <div className="field-value strong tabular">
                      {selectedBooking.checkInDate || "—"} →{" "}
                      {selectedBooking.checkOutDate || "—"}
                    </div>
                  </div>

                  <div>
                    <div className="field-label">Re Check-in / Re Check-out</div>
                    <div className="field-value tabular">
                      {selectedBooking.reCheckInDate ||
                      selectedBooking.reCheckOutDate
                        ? `${selectedBooking.reCheckInDate || "—"} → ${
                            selectedBooking.reCheckOutDate || "—"
                          }`
                        : "—"}
                    </div>
                  </div>

                  <div>
                    <div className="field-label">Room Type & Requirement</div>
                    <div className="field-value">
                      {[
                        selectedBooking.roomType,
                        selectedBooking.roomRequirement,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </div>
                  </div>

                  <div>
                    <div className="field-label">
                      Meal Plan · Pax · Adults · Child · Nights
                    </div>
                    <div className="field-value tabular">
                      {[
                        selectedBooking.mealPlan || "—",
                        selectedBooking.totalPax
                          ? `Pax: ${selectedBooking.totalPax}`
                          : "",
                        selectedBooking.totalAdults
                          ? `Adults: ${selectedBooking.totalAdults}`
                          : "",
                        selectedBooking.totalChildren
                          ? `Child: ${selectedBooking.totalChildren}`
                          : "",
                        selectedBooking.totalNights
                          ? `${selectedBooking.totalNights} Nights`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-header-bar">
                  <h3 className="card-title">Rate &amp; Advance Payment</h3>
                </div>
                <div className="detail-grid">
                  <div>
                    <div className="field-label">Rate</div>
                    <div
                      className={`field-value tabular${
                        selectedBooking.rate ? " strong" : ""
                      }`}
                    >
                      {selectedBooking.rate || "Not set"}
                    </div>
                  </div>

                  <div>
                    <div className="field-label">Advance Payment</div>
                    <div className="advance-row">
                      <span
                        className={`badge ${
                          !selectedBooking.advanceRequired
                            ? "badge-muted"
                            : selectedBooking.advancePaid
                              ? "badge-confirmed"
                              : "badge-confirmation_pending"
                        }`}
                      >
                        {!selectedBooking.advanceRequired
                          ? "Not Required"
                          : selectedBooking.advancePaid
                            ? "Required · Paid"
                            : "Required · Pending"}
                      </span>

                      {selectedBooking.advanceRequired &&
                        selectedBooking.advanceAmount && (
                          <strong className="tabular">
                            {selectedBooking.advanceAmount}
                          </strong>
                        )}

                      {selectedBooking.advanceRequired && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            handleAdvancePaidToggle(selectedBooking)
                          }
                        >
                          {selectedBooking.advancePaid
                            ? "Mark Unpaid"
                            : "Mark Paid"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {selectedBooking.notes && (
                  <div className="notes-box">
                    <span className="field-label" style={{ margin: 0 }}>
                      Notes:
                    </span>{" "}
                    {selectedBooking.notes}
                  </div>
                )}
              </div>

              <div className="card">
                <div className="query-header">
                  <h3 className="card-title">WhatsApp Booking Query</h3>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleCopyQuery(selectedBooking)}
                  >
                    Copy
                  </button>
                </div>
                <pre className="query-pre">{selectedBooking.formattedQuery}</pre>
              </div>
            </div>
          )}
        </section>
      </main>

      <button
        type="button"
        className="btn btn-primary fab-new"
        onClick={() => openNewBooking(null)}
        title="New Booking (N)"
      >
        + New
      </button>

      {toast && (
        <div
          className={`toast${toast.error ? " error" : ""}`}
          role="status"
          aria-live="polite"
        >
          {toast.text}
        </div>
      )}

      <BookingModal
        open={bookingModal.open}
        editingId={bookingModal.editingId}
        initialData={bookingModal.initialData}
        existingBookings={activeBookings}
        savedHotels={savedHotels}
        saving={savingBooking}
        serverError={bookingServerError}
        onClose={() => {
          setBookingServerError("");
          setBookingModal({ open: false, editingId: "", initialData: null });
        }}
        onSubmit={handleSaveBooking}
      />

      <ImportModal
        open={importOpen}
        importing={importing}
        onClose={() => setImportOpen(false)}
        onImportText={handleImportText}
        onImportSheetRows={handleImportSheetRows}
        onImportStaysJson={handleImportStaysJson}
      />

      <ExportModal
        open={exportOpen}
        activeBookings={activeBookings}
        filteredBookings={filteredBookings}
        isFiltered={
          activeFilter !== "all" ||
          searchQuery.trim() !== "" ||
          activeFilterCount > 0
        }
        onClose={() => setExportOpen(false)}
        onCopySheet={handleCopySheet}
      />

      <HotelsModal
        open={hotelsOpen}
        hotels={savedHotels}
        onClose={() => setHotelsOpen(false)}
        onUseHotel={(hotel) =>
          openNewBooking({
            propertyName: hotel.propertyName,
            city: hotel.city,
            roomType: hotel.defaultRoomType,
            advanceRequired: hotel.advanceRequired,
          })
        }
        onRemoveHotel={handleRemoveHotel}
        onMergeHotels={handleMergeHotels}
      />

      <DeleteModal
        open={deleteOpen}
        guestName={selectedBooking?.guestName ?? ""}
        deleting={deleting}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteConfirm}
      />

      <ShortcutsModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      <PublicPinModal
        open={publicPinOpen}
        onClose={() => setPublicPinOpen(false)}
        onNotify={showToast}
      />

      {statusConfirm && (
        <div
          className="modal-backdrop"
          onClick={() => setStatusConfirm(null)}
        >
          <div
            className="modal modal-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm status change"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 className="modal-title">Change Confirmed Status?</h2>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0 }}>
                Booking for{" "}
                <strong>
                  {statusConfirm.booking.guestName || "Unnamed guest"}
                </strong>{" "}
                is currently <strong>Confirmed</strong>. Change tag to{" "}
                <strong>
                  {STATUS_OPTIONS.find(
                    (s) => s.code === statusConfirm.nextStatus,
                  )?.label ?? statusConfirm.nextStatus}
                </strong>
                ?
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setStatusConfirm(null)}
              >
                Keep Confirmed
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const { booking, nextStatus } = statusConfirm;
                  setStatusConfirm(null);
                  applyStatusChange(booking, nextStatus);
                }}
              >
                Confirm Change
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
