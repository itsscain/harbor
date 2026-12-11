import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getMyHousehold } from "@/lib/household";
import { isPushConfigured, env } from "@/lib/env";
import { mergePrefs } from "@/lib/notifications/prefs";
import { tzFromSettings } from "@/lib/tz";
import { PageHeader } from "@/components/ui/PageHeader";
import { readAppearance } from "@/lib/kiosk/appearance";
import { SettingsList, type SettingsData } from "@/components/app/settings/SettingsList";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

// Settings — a short list of plain rows; each opens one small sheet.
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="Settings" subtitle="No household yet." />;
  const { open } = await searchParams;
  const supabase = await createClient();
  const s = (household.settings ?? {}) as Record<string, unknown>;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [{ count: screens }, { data: sources }, prefsRes] = await Promise.all([
    supabase.from("device_pairings").select("id", { count: "exact", head: true }).eq("household_id", household.id),
    supabase.from("calendar_sources").select("kind").eq("household_id", household.id).is("deleted_at", null),
    supabase.from("notification_preferences").select("prefs").eq("parent_id", user?.id ?? "").maybeSingle(),
  ]);
  const google = (sources ?? []).filter((x) => x.kind === "google").length;
  const others = (sources ?? []).length - google;
  const calendars =
    !google && !others
      ? "Add Google, iCloud, Outlook or school calendars"
      : [google ? `Google (${google})` : null, others ? `${others} subscribed` : null].filter(Boolean).join(" · ");

  const data: SettingsData = {
    familyName: household.name,
    timezone: tzFromSettings(s),
    pinSet: !!household.parent_pin_hash,
    wall: {
      screensaver: s.screensaver !== false,
      idleSeconds: typeof s.idleSeconds === "number" ? s.idleSeconds : 120,
      quietStart: typeof s.quietStart === "string" ? s.quietStart : null,
      quietEnd: typeof s.quietEnd === "string" ? s.quietEnd : null,
      learnRests: s.learnRestsAtNight !== false,
      weatherCity: (s.weather as { label?: string } | undefined)?.label ?? "",
      photos: Array.isArray(s.homePhotos) ? (s.homePhotos as string[]) : [],
      appearance: readAppearance(s),
    },
    screens: screens ?? 0,
    calendars,
    theme: (await cookies()).get("harbor-theme")?.value === "light" ? "light" : "dark",
    notifications: { pushConfigured: isPushConfigured(), vapidPublicKey: env.vapidPublicKey, prefs: mergePrefs(prefsRes.data?.prefs ?? null) },
    open: open ?? null,
  };

  return (
    <>
      <PageHeader title="Settings" />
      <SettingsList data={data} />
    </>
  );
}
