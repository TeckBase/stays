import { cookies } from "next/headers";
import { Suspense } from "react";
import { PublicSalesView } from "@/components/PublicSalesView";
import { getPublicAccessConfig, listBookingsAndHotels } from "@/lib/db";
import {
  PUBLIC_ACCESS_COOKIE,
  getPublicCodeOwnerEmail,
  verifyPublicUnlockToken,
} from "@/lib/public-access";
import type { Booking } from "@/lib/types";

export const dynamic = "force-dynamic";

async function PublicSalesLoader() {
  const ownerEmail = getPublicCodeOwnerEmail();
  let enabled = false;
  let unlocked = false;
  let bookings: Booking[] = [];

  try {
    const config = await getPublicAccessConfig();
    enabled = config.enabled;
    if (config.enabled && config.pinVersion) {
      const cookieStore = await cookies();
      const token = cookieStore.get(PUBLIC_ACCESS_COOKIE)?.value;
      unlocked = verifyPublicUnlockToken(token, config.pinVersion);
      if (unlocked) {
        const payload = await listBookingsAndHotels();
        bookings = payload.bookings;
      }
    }
  } catch {
    enabled = false;
    unlocked = false;
    bookings = [];
  }

  return (
    <PublicSalesView
      initialUnlocked={unlocked}
      initialEnabled={enabled}
      ownerEmail={ownerEmail}
      initialBookings={bookings}
    />
  );
}

export default function PublicViewPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-shell">
          <div className="auth-card">
            <p className="auth-note">Loading public view…</p>
          </div>
        </main>
      }
    >
      <PublicSalesLoader />
    </Suspense>
  );
}
