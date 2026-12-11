import { createClient } from "@/lib/supabase/server";
import { getMyHousehold } from "@/lib/household";
import { PageHeader } from "@/components/ui/PageHeader";
import { FamilyList, type ListItem } from "@/components/app/plan/FamilyLists";
import { ListsNav, type ListTab } from "@/components/app/lists/ListsNav";

export const metadata = { title: "Lists" };
export const dynamic = "force-dynamic";

// The family's lists — Groceries, To-do and any the family makes — on your phone, the same as the wall.
export default async function ListsPage({ searchParams }: { searchParams: Promise<{ list?: string }> }) {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="Lists" subtitle="No household yet." />;
  const { list } = await searchParams;
  const supabase = await createClient();
  const [{ data: lists }, { data: rows }] = await Promise.all([
    supabase
      .from("lists")
      .select("id, name, kind, icon, show_on_wall, sort_order")
      .eq("household_id", household.id)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at"),
    supabase
      .from("list_items")
      .select("id, name, checked, list_id, list_kind, added_by_label, category, created_at")
      .eq("household_id", household.id)
      .is("deleted_at", null)
      .order("created_at"),
  ]);
  const all = lists ?? [];
  // Old links (?list=todo) still land on the right list.
  const current = all.find((l) => l.id === list) ?? all.find((l) => l.kind === list) ?? all[0];
  const items = rows ?? [];
  const onList = (id: string) => items.filter((r) => r.list_id === id);
  const tabs: ListTab[] = all.map((l) => ({
    id: l.id,
    name: l.name,
    icon: l.icon,
    kind: l.kind as ListTab["kind"],
    showOnWall: l.show_on_wall,
    open: onList(l.id).filter((r) => !r.checked).length,
  }));

  return (
    <>
      <PageHeader title="Lists" subtitle="The same lists as the wall — add here or there." />
      <ListsNav lists={tabs} currentId={current?.id ?? null} />
      {current ? (
        <FamilyList
          key={current.id}
          listId={current.id}
          kind={current.kind as "grocery" | "todo" | "custom"}
          icon={current.icon}
          items={onList(current.id).map((r): ListItem => ({ id: r.id, name: r.name, checked: r.checked, addedBy: r.added_by_label, category: r.category }))}
        />
      ) : (
        <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-fg-muted">No lists yet — make one above.</p>
      )}
    </>
  );
}
