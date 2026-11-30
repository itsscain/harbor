"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart, ImagePlus, Loader2, MonitorOff } from "lucide-react";
import { Sheet, SheetActions, useSheetClose } from "@/components/ui/Sheet";
import { Toggle } from "@/components/ui/Toggle";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { useToast } from "@/components/ui/Toast";
import { createClient } from "@/lib/supabase/client";
import { addPhoto, updatePhoto, deletePhoto, restorePhoto } from "@/app/app/(parent)/photos/photo-actions";
import { cn } from "@/lib/cn";

export type PhotoRow = { id: string; thumb: string | null; display: string | null; caption: string | null; showOnWall: boolean; favorite: boolean };

/** Re-encode a picked photo at most `max` px on its long edge (WebP). Going through a canvas also
 *  drops the photo's EXIF — GPS location, camera details — before it leaves the phone. */
async function resized(file: File, max: number): Promise<{ blob: Blob; width: number; height: number }> {
  let src: CanvasImageSource;
  let w: number;
  let h: number;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    src = bmp;
    w = bmp.width;
    h = bmp.height;
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      src = img;
      w = img.naturalWidth;
      h = img.naturalHeight;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  }
  const scale = Math.min(1, max / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h, 0, 0, cw, ch);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/webp", 0.85));
  return { blob, width: cw, height: ch };
}

/** The family's photos on the phone: add many at once, caption, favorite, keep off the wall, remove. */
export function PhotosApp({ householdId, photos }: { householdId: string; photos: PhotoRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [editing, setEditing] = useState<PhotoRow | null>(null);
  const [gone, hide] = useOptimistic<string[], string>([], (cur, id) => [...cur, id]);
  const [, start] = useTransition();
  const live = photos.filter((p) => !gone.includes(p.id));

  async function upload(files: FileList | null) {
    const list = Array.from(files ?? [])
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, 30);
    if (!list.length) return;
    const supabase = createClient();
    let ok = 0;
    setBusy({ done: 0, total: list.length });
    for (const f of list) {
      try {
        const id = crypto.randomUUID();
        const [display, thumb] = await Promise.all([resized(f, 2048), resized(f, 480)]);
        const base = `${householdId}/${id}`;
        const up1 = await supabase.storage.from("family-photos").upload(`${base}/display.webp`, display.blob, { contentType: "image/webp", upsert: false });
        if (up1.error) throw up1.error;
        const up2 = await supabase.storage.from("family-photos").upload(`${base}/thumb.webp`, thumb.blob, { contentType: "image/webp", upsert: false });
        if (up2.error) throw up2.error;
        const r = await addPhoto({ id, width: display.width, height: display.height, takenAt: f.lastModified ? new Date(f.lastModified).toISOString() : null });
        if (r.ok) ok++;
      } catch {
        /* counted below */
      }
      setBusy((b) => (b ? { ...b, done: b.done + 1 } : b));
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    if (ok === list.length) toast.success(ok === 1 ? "Photo added — it's on the wall" : `${ok} photos added — they're on the wall`);
    else if (ok > 0) toast.error(`${ok} of ${list.length} photos added — try the rest again`);
    else toast.error("Couldn't add those photos. Try again.");
    start(() => router.refresh());
  }

  return (
    <>
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
      <div className="mb-5 flex items-center justify-between gap-3">
        <p className="text-sm text-fg-muted">{live.length ? `${live.length} ${live.length === 1 ? "photo" : "photos"}` : "No photos yet"}</p>
        <Button onClick={() => input.current?.click()} disabled={!!busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
          {busy ? `Adding ${Math.min(busy.done + 1, busy.total)} of ${busy.total}…` : "Add photos"}
        </Button>
      </div>

      {live.length === 0 ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="tap w-full rounded-2xl border border-dashed border-line bg-surface p-6 text-left text-sm text-fg-muted"
        >
          Add a few favorite family photos. The wall shows them on its Photos tab and turns into a photo frame when nobody&apos;s using it. They&apos;re
          private to your family, and location data is removed before they leave your phone.
        </button>
      ) : (
        <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
          {live.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setEditing(p)} className="tap relative block aspect-square w-full overflow-hidden rounded-xl bg-surface-2" aria-label={p.caption ?? "Photo"}>
                {p.thumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.thumb} alt="" loading="lazy" className={cn("h-full w-full object-cover", !p.showOnWall && "opacity-50")} />
                )}
                {p.favorite && (
                  <span className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/45 text-white">
                    <Heart className="h-3.5 w-3.5 fill-current" />
                  </span>
                )}
                {!p.showOnWall && (
                  <span className="absolute bottom-1 left-1 grid h-6 w-6 place-items-center rounded-full bg-black/55 text-white" aria-label="Not on the wall">
                    <MonitorOff className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Photo">
        {editing && <PhotoForm key={editing.id} photo={editing} onDeleted={(id) => hide(id)} />}
      </Sheet>
    </>
  );
}

function PhotoForm({ photo, onDeleted }: { photo: PhotoRow; onDeleted: (id: string) => void }) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  const [caption, setCaption] = useState(photo.caption ?? "");
  const [onWall, setOnWall] = useState(photo.showOnWall);
  const [fav, setFav] = useState(photo.favorite);
  return (
    <div className="space-y-5 pb-1">
      {photo.display && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.display} alt={photo.caption ?? ""} className="max-h-[45vh] w-full rounded-xl bg-surface-2 object-contain" />
      )}
      <Field label="Caption" htmlFor="ph-cap" hint="Shows on the wall under the photo.">
        <Input id="ph-cap" value={caption} maxLength={140} onChange={(e) => setCaption(e.target.value)} placeholder="Beach day, summer 2026" />
      </Field>
      <div className="divide-y divide-line rounded-xl border border-line px-3.5">
        <Toggle checked={onWall} onChange={setOnWall} label="Show on the wall" hint="Off keeps it on phones only" />
        <Toggle checked={fav} onChange={setFav} label="Favorite" hint="Favorites come first in the photo frame" />
      </div>
      <SheetActions className="sm:justify-between">
        <Button
          type="button"
          variant="ghost"
          className="text-error"
          disabled={pending}
          onClick={() => run(() => deletePhoto(photo.id), { optimistic: () => onDeleted(photo.id), undo: () => restorePhoto(photo.id), onDone: () => close?.() })}
        >
          Remove photo
        </Button>
        <Button
          size="lg"
          disabled={pending}
          onClick={() => run(() => updatePhoto(photo.id, { caption, showOnWall: onWall, favorite: fav }), { onDone: () => close?.() })}
        >
          Save
        </Button>
      </SheetActions>
    </div>
  );
}
