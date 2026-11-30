"use client";

import { useRef, useState } from "react";
import { Camera, Loader2, Trash2, ImagePlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { saveChildPhoto } from "@/app/app/(parent)/actions";
import { savePersonPhoto } from "@/app/app/(parent)/family/family-actions";

/** Center-crop a picked photo to a square and re-encode it at most `max` px. Re-encoding through a
 *  canvas also drops the photo's EXIF (GPS location, camera details) before it leaves the phone.
 *  WebP where the browser can encode it, PNG otherwise. */
async function squareImage(file: File, max = 512): Promise<Blob> {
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
  const side = Math.min(w, h);
  const out = Math.max(1, Math.min(max, side));
  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out, out);
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/webp", 0.86),
  );
}

/** Upload / change / remove the photo for a family member — a kid or a grown-up. The photo is
 *  squared and shrunk on the phone, stored under the member's own folder (storage policies only
 *  let a family write its own members' folders), then saved to their profile. */
export function MemberPhotoField({
  kind,
  memberId,
  name,
  photoUrl,
  color,
}: {
  kind: "child" | "person";
  memberId: string;
  name: string;
  photoUrl: string | null;
  color: string;
}) {
  const [url, setUrl] = useState<string | null>(photoUrl);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function persist(next: string | null) {
    if (kind === "child") {
      await saveChildPhoto(memberId, next);
      return;
    }
    const r = await savePersonPhoto(memberId, next);
    if (!r.ok) throw new Error(r.error);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return setErr("Please choose a photo.");
    if (file.size > 25 * 1024 * 1024) return setErr("That photo is too big — try another.");
    setErr(null);
    setBusy(true);
    try {
      let blob: Blob;
      try {
        blob = await squareImage(file);
      } catch {
        throw new Error("read");
      }
      const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/jpeg" ? "jpg" : "png";
      const path = `${memberId}/avatar-${Date.now()}.${ext}`;
      const supabase = createClient();
      const { error } = await supabase.storage
        .from("child-photos")
        .upload(path, blob, { contentType: blob.type || "image/png", cacheControl: "31536000", upsert: false });
      if (error) throw error;
      const { data } = supabase.storage.from("child-photos").getPublicUrl(path);
      await persist(data.publicUrl);
      setUrl(data.publicUrl);
    } catch (x) {
      setErr(x instanceof Error && x.message === "read" ? "Couldn't read that photo — try a JPEG or PNG." : "Upload failed — please try again.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    setErr(null);
    try {
      await persist(null);
      setUrl(null);
    } catch {
      setErr("Couldn't remove the photo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-4">
      <div
        className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full"
        style={{ background: color + "1f", boxShadow: `inset 0 0 0 2px ${color}` }}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={name} className="h-full w-full object-cover" />
        ) : (
          <span className="font-display text-2xl font-bold" style={{ color }}>
            {name.charAt(0).toUpperCase() || "?"}
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-surface/70">
            <Loader2 className="h-6 w-6 animate-spin text-fg" />
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="tap inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-sm font-semibold text-fg disabled:opacity-50"
          >
            {url ? <Camera className="h-4 w-4" /> : <ImagePlus className="h-4 w-4" />}
            {url ? "Change photo" : "Add a photo"}
          </button>
          {url && (
            <button
              type="button"
              disabled={busy}
              onClick={remove}
              className="tap inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-fg-muted hover:text-error disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" /> Remove
            </button>
          )}
        </div>
        <p className="text-xs text-fg-muted">{err ?? "Shows on the wall. Location details are removed."}</p>
      </div>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
    </div>
  );
}
