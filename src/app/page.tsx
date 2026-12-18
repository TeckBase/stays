import { Suspense } from "react";
import { redirect } from "next/navigation";
import { StaysApp } from "@/components/StaysApp";
import { getAuthorizedSession } from "@/lib/auth/server";
import { listBookingsAndHotels } from "@/lib/db";
import type { BookingsPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

async function AuthenticatedStays() {
  const { session, forbidden } = await getAuthorizedSession();
  if (forbidden) {
    redirect("/auth/sign-in?error=forbidden");
  }
  if (!session?.user) {
    redirect("/auth/sign-in");
  }

  let initialData: BookingsPayload | null = null;
  try {
    initialData = await listBookingsAndHotels();
  } catch {
    initialData = null;
  }

  return (
    <StaysApp
      initialData={initialData}
      userEmail={session.user.email}
      userName={session.user.name}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="auth-shell">
          <div className="auth-card">
            <p className="auth-note">Loading Stays…</p>
          </div>
        </main>
      }
    >
      <AuthenticatedStays />
    </Suspense>
  );
}
