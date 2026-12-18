import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { getAuthorizedSession } from "@/lib/auth/server";
import { SignInForm } from "./SignInForm";

export const dynamic = "force-dynamic";

interface SignInPageProps {
  searchParams: Promise<{ error?: string; reset?: string }>;
}

async function SignInContent({ searchParams }: SignInPageProps) {
  const params = await searchParams;

  try {
    const { session } = await getAuthorizedSession();
    if (session?.user) {
      redirect("/");
    }
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      String((err as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
    ) {
      throw err;
    }
  }

  const initialError =
    params.error === "forbidden"
      ? "This account is not on the authorized Stays allowlist."
      : undefined;
  const initialNotice =
    params.reset === "1"
      ? "Password updated. Sign in with your new password."
      : undefined;

  return (
    <SignInForm initialError={initialError} initialNotice={initialNotice} />
  );
}

export default function SignInPage(props: SignInPageProps) {
  return (
    <AuthShell subtitle="Sign in to manage bookings & vendor queries">
      <Suspense fallback={<div className="auth-note">Loading…</div>}>
        <SignInContent searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}
