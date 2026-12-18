import { StaysApp } from "@/components/StaysApp";
import { listBookingsAndHotels } from "@/lib/db";
import type { BookingsPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let initialData: BookingsPayload | null = null;
  try {
    initialData = await listBookingsAndHotels();
  } catch {
    initialData = null;
  }

  return <StaysApp initialData={initialData} />;
}
