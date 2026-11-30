"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Heart, Images, Pause, Play, X } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import { usePhotoUrls } from "@/lib/kiosk/media";
import { KEmpty, KIconButton } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;

/** PHOTOS (Harbor 3 · P5) — the family's photos on the wall: a grid, and a full-screen viewer with
 *  a slideshow. Photos come from the parents' phones (More → Photos); the wall keeps them. */
export function PhotosView({ kiosk }: { kiosk: Kiosk }) {
  const state = kiosk.state;
  const photos = (state?.snapshot.photos ?? [])
    .filter((p) => p.show_on_wall && !p.deleted_at)
    .sort((a, b) => (b.taken_at ?? b.created_at).localeCompare(a.taken_at ?? a.created_at))
    .slice(0, 120);
  const ids = photos.map((p) => p.id);
  const thumbs = usePhotoUrls(state?.deviceSecret, ids, "thumb");
  const [open, setOpen] = useState<number | null>(null);

  if (!photos.length) {
    return (
      <div className="grid h-full place-items-center p-4">
        <div className="rounded-2xl bg-kpanel px-10 py-8 shadow-k ring-1 ring-kline/60">
          <KEmpty icon={Images} title="No family photos yet" hint="Add photos from the Harbor app — More → Photos. They show here and on the resting wall." />
        </div>
      </div>
    );
  }
  return (
    <div className="h-full min-h-0 overflow-y-auto p-4">
      <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-4 xl:grid-cols-5">
        {photos.map((p, i) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setOpen(i)}
            className="kiosk-tap group relative aspect-square overflow-hidden rounded-2xl bg-kraise ring-1 ring-kline/50"
            aria-label={p.caption ?? "Family photo"}
          >
            {thumbs[p.id] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumbs[p.id]} alt="" draggable={false} className="h-full w-full object-cover transition duration-300 group-active:scale-[0.98]" />
            ) : (
              <span className="block h-full w-full animate-pulse bg-kraise" />
            )}
            {p.favorite && (
              <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/45 text-white">
                <Heart className="h-4 w-4 fill-current" />
              </span>
            )}
            {p.caption && (
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-6 text-left text-sm font-semibold text-white">
                {p.caption}
              </span>
            )}
          </button>
        ))}
      </div>
      {open != null && <Viewer kiosk={kiosk} ids={ids} captions={photos.map((p) => p.caption)} start={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Viewer({ kiosk, ids, captions, start, onClose }: { kiosk: Kiosk; ids: string[]; captions: (string | null)[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [playing, setPlaying] = useState(false);
  // The one on screen and its neighbours, at full size.
  const near = [ids[(i - 1 + ids.length) % ids.length], ids[i], ids[(i + 1) % ids.length]];
  const big = usePhotoUrls(kiosk.state?.deviceSecret, [...new Set(near)], "display");
  const thumbs = usePhotoUrls(kiosk.state?.deviceSecret, [ids[i]], "thumb");
  const go = (d: number) => setI((x) => (x + d + ids.length) % ids.length);
  useEffect(() => {
    if (!playing || ids.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % ids.length), 6000);
    return () => clearInterval(t);
  }, [playing, ids.length]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((x) => (x + 1) % ids.length);
      if (e.key === "ArrowLeft") setI((x) => (x - 1 + ids.length) % ids.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ids.length, onClose]);
  const src = big[ids[i]] ?? thumbs[ids[i]];

  return (
    <div className="fixed inset-0 z-[55] bg-black" role="dialog" aria-modal="true" aria-label="Photo">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={ids[i]} src={src} alt={captions[i] ?? ""} draggable={false} className="animate-enter absolute inset-0 h-full w-full object-contain" />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-white/60">Loading…</div>
      )}
      {captions[i] && (
        <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-10 pb-8 pt-16 text-center text-2xl font-semibold text-white">{captions[i]}</p>
      )}
      <div className="absolute right-5 top-5 flex gap-2">
        {ids.length > 1 && (
          <KIconButton variant="ghost" onClick={() => setPlaying((v) => !v)} aria-label={playing ? "Pause slideshow" : "Play slideshow"} className="bg-black/40 text-white hover:bg-black/60">
            {playing ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}
          </KIconButton>
        )}
        <KIconButton variant="ghost" onClick={onClose} aria-label="Close" className="bg-black/40 text-white hover:bg-black/60">
          <X className="h-6 w-6" />
        </KIconButton>
      </div>
      {ids.length > 1 && (
        <>
          <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className={cn("kiosk-tap absolute left-0 top-0 grid h-full w-[18%] place-items-center text-white/80")}>
            <span className="grid h-14 w-14 place-items-center rounded-full bg-black/35">
              <ChevronLeft className="h-8 w-8" />
            </span>
          </button>
          <button type="button" onClick={() => go(1)} aria-label="Next photo" className="kiosk-tap absolute right-0 top-20 grid h-[calc(100%-5rem)] w-[18%] place-items-center text-white/80">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-black/35">
              <ChevronRight className="h-8 w-8" />
            </span>
          </button>
        </>
      )}
    </div>
  );
}
