import { cookies } from "next/headers";
import { Suspense } from "react";
import { PublicSalesView } from "@/components/PublicSalesView";
import { getPublicAccessConfig } from "@/lib/db";
import {
  PUBLIC_ACCESS_COOKIE,
  getPublicCodeOwnerEmail,
  verifyPublicUnlockToken,
} from "@/lib/public-access";

export const dynamic = "force-dynamic";

async function PublicLookupLoader() {
  const ownerEmail = getPublicCodeOwnerEmail();
  let enabled = false;
  let unlocked = false;

  try {
    const config = await getPublicAccessConfig();
    enabled = config.enabled;
    if (config.enabled && config.pinVersion) {
      const cookieStore = await cookies();
      const token = cookieStore.get(PUBLIC_ACCESS_COOKIE)?.value;
      unlocked = verifyPublicUnlockToken(token, config.pinVersion);
    }
  } catch {
    enabled = false;
    unlocked = false;
  }

  return (
    <PublicSalesView
      initialUnlocked={unlocked}
      initialEnabled={enabled}
      ownerEmail={ownerEmail}
    />
  );
}

export default function PublicViewPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-shell">
          <div className="auth-card">
            <p className="auth-note">Loading lookup…</p>
          </div>
        </main>
      }
    >
      <PublicLookupLoader />
    </Suspense>
  );
}
