import { createClient } from "@/lib/supabase/server";
import { getMyHousehold } from "@/lib/household";
import { PageHeader } from "@/components/ui/PageHeader";
import { PhotosApp, type PhotoRow } from "@/components/app/photos/PhotosApp";

export const metadata = { title: "Photos" };
export const dynamic = "force-dynamic";

// Photos (Harbor 3) — the family's photos for the wall: its Photos tab and the photo frame it
// becomes when nobody's using it. Private: links here are signed for an hour.
export default async function PhotosPage() {
  const household = await getMyHousehold();
  if (!household) return <PageHeader title="Photos" subtitle="No household yet." />;
  const supabase = await createClient();
  const { data } = await supabase
    .from("photos")
    .select("id, path_thumb, path_display, caption, show_on_wall, favorite, taken_at, created_at")
    .eq("household_id", household.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(300);
  const rows = data ?? [];
  const paths = rows.flatMap((r) => [r.path_thumb, r.path_display]);
  const signed = paths.length ? (await supabase.storage.from("family-photos").createSignedUrls(paths, 3600)).data ?? [] : [];
  const urlOf = new Map(signed.filter((s) => s.path && s.signedUrl).map((s) => [s.path!, s.signedUrl]));
  const photos: PhotoRow[] = rows.map((r) => ({
    id: r.id,
    thumb: urlOf.get(r.path_thumb) ?? null,
    display: urlOf.get(r.path_display) ?? null,
    caption: r.caption,
    showOnWall: r.show_on_wall,
    favorite: r.favorite,
  }));
  return (
    <>
      <PageHeader title="Photos" subtitle="Your family's photos — on the wall's Photos tab and its photo frame." />
      <PhotosApp householdId={household.id} photos={photos} />
    </>
  );
}
