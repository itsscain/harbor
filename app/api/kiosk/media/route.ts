import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Harbor 3 · P5 — family photos for a paired wall. The bucket is private; a wall proves itself
// with its device secret and gets 10-minute signed links for ITS family's photos only (the RPC
// checks the secret and returns just that household's paths). The wall caches the bytes, so it
// asks again only for photos it hasn't kept yet.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  let body: { secret?: unknown; ids?: unknown; size?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const secret = typeof body.secret === "string" && UUID.test(body.secret) ? body.secret : null;
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter((x): x is string => typeof x === "string" && UUID.test(x)))].slice(0, 60) : [];
  const size = body.size === "display" ? "display" : "thumb";
  if (!secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!ids.length) return NextResponse.json({ urls: {} });

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ error: "unconfigured" }, { status: 503 });
  }
  const { data, error } = await admin.rpc("rpc_kiosk_photo_paths", { p_secret: secret, p_ids: ids });
  if (error) {
    const unauthorized = /unauthorized_device/.test(error.message);
    return NextResponse.json({ error: unauthorized ? "unauthorized" : "failed" }, { status: unauthorized ? 401 : 500 });
  }
  const rows = (data ?? []) as { id: string; path_display: string; path_thumb: string }[];
  if (!rows.length) return NextResponse.json({ urls: {} });
  const paths = rows.map((r) => (size === "display" ? r.path_display : r.path_thumb));
  const { data: signed, error: signErr } = await admin.storage.from("family-photos").createSignedUrls(paths, 600);
  if (signErr || !signed) return NextResponse.json({ error: "failed" }, { status: 500 });
  const urls: Record<string, string> = {};
  rows.forEach((r, i) => {
    const s = signed[i];
    if (s?.signedUrl && !s.error) urls[r.id] = s.signedUrl;
  });
  return NextResponse.json({ urls }, { headers: { "cache-control": "no-store" } });
}
