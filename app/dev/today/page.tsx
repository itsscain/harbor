import { notFound } from "next/navigation";
import { TodayPreview } from "./TodayPreview";

// Development-only: the redesigned Today screen with mock data (404s in production builds).
// /dev/today  (?settled=1 = a family past setup: the what's-new note instead of the setup card ·
//              ?first=1 = a brand-new account: the welcome)
export const dynamic = "force-dynamic";

export default async function DevTodayPage({ searchParams }: { searchParams: Promise<{ settled?: string; first?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { settled, first } = await searchParams;
  return <TodayPreview settled={settled === "1"} first={first === "1"} />;
}
