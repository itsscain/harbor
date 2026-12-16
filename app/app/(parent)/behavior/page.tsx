import { createClient } from "@/lib/supabase/server";
import { getMyHousehold } from "@/lib/household";
import { PageHeader } from "@/components/ui/PageHeader";
import { GuideLink } from "@/components/app/help/GuideLink";
import { BehaviorHub } from "@/components/app/behavior/BehaviorHub";
import { loadBehavior } from "@/lib/behavior-load";

export const metadata = { title: "Behavior" };
export const dynamic = "force-dynamic";

// Behavior — every kid's day in one place: slips, what they set off, the day's score, and the
// family's plan (what a slip brings, the same every time).
export default async function BehaviorPage() {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="Behavior" subtitle="No household yet." />;
  const supabase = await createClient();
  const data = await loadBehavior(supabase, household);
  return (
    <>
      <PageHeader title="Behavior" subtitle="Slips, what they bring, and each kid's day." actions={<GuideLink guide="behavior" />} />
      <BehaviorHub data={data} />
    </>
  );
}
