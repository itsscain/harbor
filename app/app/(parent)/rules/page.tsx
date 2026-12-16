import { createClient } from "@/lib/supabase/server";
import { getMyHousehold } from "@/lib/household";
import { PageHeader } from "@/components/ui/PageHeader";
import { RulesView, type Rule } from "@/components/app/rules/RulesView";
import { slipsOnBoard } from "@/lib/slips";

export const metadata = { title: "House rules" };
export const dynamic = "force-dynamic";

// House rules — a few clear rules on the wall, the same calm steps if one is broken, and the
// family's named slips (what gets logged, and what makes each right).
export default async function RulesPage() {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="House rules" subtitle="No household yet." />;
  const supabase = await createClient();
  const { data } = await supabase.from("house_rules").select("id, kind, title, detail, emoji, level").eq("household_id", household.id).is("deleted_at", null).order("sort_order");
  const rules: Rule[] = (data ?? []).map((r) => ({ ...r, kind: r.kind === "consequence" ? "consequence" : r.kind === "slip" ? "slip" : "rule" }));
  return (
    <>
      <PageHeader title="House rules" subtitle="Clear rules on the wall, and calm steps if one is broken." />
      <RulesView rules={rules} slipsOnBoard={slipsOnBoard(household.settings)} />
    </>
  );
}
