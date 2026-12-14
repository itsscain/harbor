import { PageHeader } from "@/components/ui/PageHeader";
import { MoreHub } from "@/components/app/MoreHub";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "More" };

// More — everything that isn't a tab: search, the everyday tools, then planning, family, a look
// back, help and setup.
export default async function MorePage() {
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("status", "unread");
  return (
    <>
      <PageHeader title="More" />
      <MoreHub unread={count ?? 0} />
    </>
  );
}
