import Link from "next/link";
import { ChevronRight, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getMyHousehold } from "@/lib/household";
import { buildTodayModel } from "@/lib/today";
import { PageHeader } from "@/components/ui/PageHeader";
import { MiniAvatar } from "@/components/ui/Chips";
import { FirstRunWelcome } from "@/components/app/FirstRunWelcome";
import { KidNow } from "@/components/app/today/KidNow";
import { AddChildLauncher } from "@/components/app/kids/AddChildSheet";
import { pickColor } from "@/lib/kiosk/colors";

export const metadata = { title: "Family" };
export const dynamic = "force-dynamic";

const ROLE: Record<string, string> = { parent: "Parent", grandparent: "Grandparent", caregiver: "Caregiver", sibling: "Big sibling" };

// Family (Harbor 3) — everyone in the home: each kid's day at a glance (one tap into their page),
// and the grown-ups who share the wall, each with their own color and photo.
export default async function FamilyPage({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="Family" subtitle="No household yet." />;
  const supabase = await createClient();
  const { add } = await searchParams;
  const [m, { data: people }, {
    data: { user },
  }] = await Promise.all([
    buildTodayModel(supabase, household),
    supabase
      .from("people")
      .select("id, name, avatar, photo_url, color, role, profile_id")
      .eq("household_id", household.id)
      .is("deleted_at", null)
      .order("sort_order"),
    supabase.auth.getUser(),
  ]);
  const grownups = people ?? [];
  // A new kid gets the first color nobody in the family has yet.
  const nextColor = pickColor([...m.kids.map((k) => k.color), ...grownups.map((p) => p.color)]);

  if (m.kids.length === 0 && grownups.length === 0) return <FirstRunWelcome defaultColor={nextColor} />;

  return (
    <>
      <PageHeader
        title="Family"
        subtitle="Everyone in your home — tap anyone for their day."
        actions={<AddChildLauncher nextColor={nextColor} autoOpen={add === "1"} variant="secondary" />}
      />

      <section aria-labelledby="fam-kids">
        <h2 id="fam-kids" className="text-eyebrow mb-2.5 text-fg-muted">
          Kids
        </h2>
        {m.kids.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line bg-surface p-5 text-sm text-fg-muted">No kids yet — add one with the button above.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {m.kids.map((k) => (
              <KidNow key={k.id} kid={k} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="fam-grownups" className="mt-7">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <h2 id="fam-grownups" className="text-eyebrow text-fg-muted">
            Grown-ups
          </h2>
          <Link href="/app/family" className="tap inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-accent">
            <UserPlus className="h-4 w-4" /> Manage
          </Link>
        </div>
        {grownups.length === 0 ? (
          <Link
            href="/app/family"
            className="tap flex items-center gap-3 rounded-2xl border border-dashed border-line bg-surface p-4 text-sm text-fg-muted"
          >
            <UserPlus className="h-5 w-5 text-accent" />
            <span className="flex-1">Add yourself and other grown-ups so the wall shows the whole family — each with a color and photo.</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
          </Link>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {grownups.map((p) => (
              <Link
                key={p.id}
                href="/app/family"
                className="tap flex items-center gap-3 rounded-2xl border border-line bg-surface p-4"
              >
                <MiniAvatar kid={{ id: p.id, name: p.name, avatar: p.avatar, photo_url: p.photo_url, color: p.color }} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold text-fg">{p.name}</p>
                  <p className="truncate text-sm text-fg-muted">
                    {ROLE[p.role] ?? "Grown-up"}
                    {user && p.profile_id === user.id ? " · you" : ""}
                  </p>
                </div>
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: p.color ?? "#56c7e0" }} aria-hidden />
                <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
