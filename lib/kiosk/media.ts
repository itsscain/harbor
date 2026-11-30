"use client";

import { useEffect, useState } from "react";

// Harbor 3 · P5 — family photos on the wall, kept on the wall. Each photo is fetched once (a
// 10-minute signed link from /api/kiosk/media) and its bytes kept in Cache Storage, so the photo
// frame keeps working offline and never re-downloads. The images never change (a caption edit
// doesn't touch them), so the key is just the photo + size. A "refresh" keeps this cache; only a
// full wipe (lost device) clears it.

export const MEDIA_CACHE = "harbor-media-v1";
const MAX_ENTRIES = 400;
export type PhotoSize = "thumb" | "display";

const keyOf = (id: string, size: PhotoSize) => `/__media/${id}/${size}`;
const objectUrls = new Map<string, string>(); // key → blob: URL (one per photo for the page's life)
const inflight = new Map<string, Promise<string | null>>();

async function fromCache(key: string): Promise<string | null> {
  if (objectUrls.has(key)) return objectUrls.get(key)!;
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open(MEDIA_CACHE);
    const hit = await cache.match(key);
    if (!hit) return null;
    const url = URL.createObjectURL(await hit.blob());
    objectUrls.set(key, url);
    return url;
  } catch {
    return null;
  }
}

async function prune(cache: Cache) {
  try {
    const keys = await cache.keys();
    if (keys.length > MAX_ENTRIES) await Promise.all(keys.slice(0, keys.length - MAX_ENTRIES).map((k) => cache.delete(k)));
  } catch {
    /* best-effort */
  }
}

/** Object URLs for these photos (cached ones at once; the rest fetched in one request). */
export async function loadPhotos(secret: string, ids: string[], size: PhotoSize): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const missing: string[] = [];
  await Promise.all(
    ids.map(async (id) => {
      const url = await fromCache(keyOf(id, size));
      if (url) out[id] = url;
      else missing.push(id);
    }),
  );
  if (!missing.length || !secret) return out;
  const want = missing.filter((id) => !inflight.has(keyOf(id, size)));
  if (want.length) {
    const batch = (async () => {
      try {
        const res = await fetch("/api/kiosk/media", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ secret, ids: want, size }),
        });
        if (!res.ok) return {} as Record<string, string>;
        return ((await res.json()) as { urls?: Record<string, string> }).urls ?? {};
      } catch {
        return {} as Record<string, string>; // offline: try again next time
      }
    })();
    for (const id of want) {
      inflight.set(
        keyOf(id, size),
        batch.then(async (signed) => {
          const link = signed[id];
          if (!link) return null;
          try {
            const img = await fetch(link);
            if (!img.ok) return null;
            const blob = await img.blob();
            if (typeof caches !== "undefined") {
              const cache = await caches.open(MEDIA_CACHE);
              await cache.put(keyOf(id, size), new Response(blob, { headers: { "content-type": blob.type || "image/webp" } }));
              void prune(cache);
            }
            const url = URL.createObjectURL(blob);
            objectUrls.set(keyOf(id, size), url);
            return url;
          } catch {
            return null;
          } finally {
            inflight.delete(keyOf(id, size));
          }
        }),
      );
    }
  }
  await Promise.all(
    missing.map(async (id) => {
      const url = await inflight.get(keyOf(id, size));
      if (url) out[id] = url;
      else if (objectUrls.has(keyOf(id, size))) out[id] = objectUrls.get(keyOf(id, size))!;
    }),
  );
  return out;
}

/** Drop the kept bytes of every photo NOT in `keep` — one removed on a phone or taken off the wall
 *  shouldn't sit on the wall's disk until the cache happens to fill up. Pass the family's complete
 *  list of photos the wall may show (never a partial one: anything missing is deleted). Brought
 *  back later (Undo), a photo is simply fetched again. */
export async function forgetPhotosExcept(keep: Iterable<string>): Promise<number> {
  const live = new Set(keep);
  const idOf = (path: string) => /^\/__media\/([^/]+)\//.exec(path)?.[1] ?? null;
  for (const key of [...objectUrls.keys()]) {
    const id = idOf(key);
    if (id && !live.has(id)) objectUrls.delete(key); // not revoked: a fading frame may still show it
  }
  if (typeof caches === "undefined") return 0;
  try {
    const cache = await caches.open(MEDIA_CACHE);
    const gone = (await cache.keys()).filter((req) => {
      const id = idOf(new URL(req.url).pathname);
      return id !== null && !live.has(id);
    });
    await Promise.all(gone.map((req) => cache.delete(req)));
    return gone.length;
  } catch {
    return 0; // best-effort; the next change tries again
  }
}

/** React: object URLs for `ids` at `size`, filled in as they arrive. */
export function usePhotoUrls(secret: string | null | undefined, ids: string[], size: PhotoSize): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = ids.join(",");
  useEffect(() => {
    let alive = true;
    if (!secret || !key) return;
    loadPhotos(secret, key.split(","), size).then((m) => {
      if (alive) setUrls((cur) => ({ ...cur, ...m }));
    });
    return () => {
      alive = false;
    };
  }, [secret, key, size]);
  return urls;
}
