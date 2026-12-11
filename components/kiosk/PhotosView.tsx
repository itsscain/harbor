"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, Heart, Images, Pause, Play, X } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskPhoto } from "@/lib/kiosk/types";
import { usePhotoUrls } from "@/lib/kiosk/media";
import { tzOf } from "@/lib/kiosk/time";
import { formatInTz } from "@/lib/tz";
import { zoomPhoto } from "./fx/transition";
import { useSwipe } from "./fx/useSwipe";
import { WallPortal } from "./fx/WallPortal";
import { PhotoStage } from "./photos/PhotoStage";
import { KButton, KEmpty, KPageHead } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;

const whenOf = (p: KioskPhoto) => p.taken_at ?? p.created_at;
/** How wide for how tall, within reason. */
const shapeOf = (p: KioskPhoto) => Math.max(0.68, Math.min(2.1, p.width && p.height ? p.width / p.height : 1.33));

/** PHOTOS (Harbor 3 · P5) — the family's photos on the wall, month by month; tap one and it grows
 *  to fill the wall (swipe for the next, or let them play). Photos come from the parents' phones
 *  (More → Photos); the wall keeps them. */
export function PhotosView({ kiosk }: { kiosk: Kiosk }) {
  const state = kiosk.state;
  const tz = tzOf(state);
  const photos = (state?.snapshot.photos ?? [])
    .filter((p) => p.show_on_wall && !p.deleted_at)
    .sort((a, b) => whenOf(b).localeCompare(whenOf(a)))
    .slice(0, 120);
  const thumbs = usePhotoUrls(
    state?.deviceSecret,
    photos.map((p) => p.id),
    "thumb",
  );
  const [open, setOpen] = useState<{ at: number; play: boolean } | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const tile = (id: string) => grid.current?.querySelector<HTMLElement>(`[data-photo="${id}"]`) ?? null;

  if (!photos.length) {
    return (
      <div className="flex h-full flex-col px-5 pb-5 pt-1">
        <KPageHead title="Photos" />
        <div className="tide-fade grid min-h-0 flex-1 place-items-center pb-16">
          <KEmpty icon={Images} title="No family photos yet" hint="Add some from the Harbor app, under More, then Photos. They show here and on the resting wall." />
        </div>
      </div>
    );
  }

  const months: { label: string; from: number; photos: KioskPhoto[] }[] = [];
  photos.forEach((p, i) => {
    const label = formatInTz(Date.parse(whenOf(p)), tz, { month: "long", year: "numeric" });
    const last = months[months.length - 1];
    if (last?.label === label) last.photos.push(p);
    else months.push({ label, from: i, photos: [p] });
  });

  return (
    <div className="flex h-full flex-col gap-2 overflow-hidden px-5 pt-1">
      <KPageHead
        title="Photos"
        right={
          photos.length > 1 && (
            <KButton variant="panel" className="h-[60px] rounded-[20px]" onClick={() => zoomPhoto("open", () => tile(photos[0].id), () => setOpen({ at: 0, play: true }))}>
              <Play className="h-5 w-5 fill-current" /> Play
            </KButton>
          )
        }
      />
      <div ref={grid} className="soft-scroll -mx-2 min-h-0 flex-1 overflow-y-auto px-2 pb-5 pt-1">
        {months.map((m) => (
          <section key={m.label} className="pb-5">
            <h2 className="tide-fade pb-2.5 pl-1 text-[17px] font-semibold text-kmute">{m.label}</h2>
            <div className="flex flex-wrap gap-2.5">
              {m.photos.map((p, n) => (
                <button
                  key={p.id}
                  type="button"
                  data-photo={p.id}
                  onClick={() => zoomPhoto("open", () => tile(p.id), () => setOpen({ at: m.from + n, play: false }))}
                  className="photo-tile tide-in pressable"
                  style={{ "--shape": shapeOf(p), "--i": m.from + n } as CSSProperties}
                  aria-label={p.caption ?? "Family photo"}
                >
                  {thumbs[p.id] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumbs[p.id]} alt="" draggable={false} onLoad={(e) => (e.currentTarget.dataset.on = "")} />
                  )}
                  {p.favorite && (
                    <span className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-black/40 text-white">
                      <Heart className="h-4 w-4 fill-current" />
                    </span>
                  )}
                  {p.caption && <span className="photo-tile__words">{p.caption}</span>}
                </button>
              ))}
              <span className="h-0 grow-[9999]" aria-hidden />
            </div>
          </section>
        ))}
      </div>
      {open && (
        <WallPortal>
          <Viewer
            kiosk={kiosk}
            photos={photos}
            thumbs={thumbs}
            at={open.at}
            play={open.play}
            tz={tz}
            onClose={(id) => zoomPhoto("close", () => tile(id), () => setOpen(null))}
          />
        </WallPortal>
      )}
    </div>
  );
}

/** One photo, the size of the wall. */
function Viewer({
  kiosk,
  photos,
  thumbs,
  at,
  play,
  tz,
  onClose,
}: {
  kiosk: Kiosk;
  photos: KioskPhoto[];
  thumbs: Record<string, string>;
  at: number;
  play: boolean;
  tz: string;
  /** Told which photo it closed on, so that one shrinks back into its place. */
  onClose: (id: string) => void;
}) {
  const count = photos.length;
  const [want, setWant] = useState(at);
  const [playing, setPlaying] = useState(play);
  const [bare, setBare] = useState(false); // the buttons are out of the way
  const i = Math.min(want, count - 1);
  const photo = photos[i];
  // The one that's up and its neighbours, sharp.
  const near = [...new Set([i, (i + 1) % count, (i - 1 + count) % count])].map((n) => photos[n].id);
  const big = usePhotoUrls(kiosk.state?.deviceSecret, near, "display");
  const go = (d: number) => setWant((i + d + count) % count);
  const swipe = useSwipe(go);

  useEffect(() => {
    if (!playing || count < 2) return;
    const t = window.setTimeout(() => setWant((i + 1) % count), 9000);
    return () => window.clearTimeout(t);
  }, [playing, i, count]);
  useEffect(() => {
    if (!playing || bare) return;
    const t = window.setTimeout(() => setBare(true), 3200);
    return () => window.clearTimeout(t);
  }, [playing, bare]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(photo.id);
      if (e.key === "ArrowRight") setWant((i + 1) % count);
      if (e.key === "ArrowLeft") setWant((i - 1 + count) % count);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, count, photo.id, onClose]);

  const quiet = cn("transition-opacity duration-500", bare && "pointer-events-none opacity-0");
  return (
    <div data-wall="night" className="fixed inset-0 z-[58] bg-[#05080c] text-white" role="dialog" aria-modal="true" aria-label={photo.caption ?? "Family photo"} {...swipe}>
      <PhotoStage
        id={photo.id}
        src={big[photo.id] ?? thumbs[photo.id]}
        whole
        drift={playing}
        fade={playing ? 2 : 0.6}
        alt={photo.caption ?? "Family photo"}
        style={{ viewTransitionName: "zoom-photo" }}
      />
      <button type="button" className="absolute inset-0 cursor-default" aria-label={bare ? "Show the buttons" : "Hide the buttons"} onClick={() => setBare((b) => !b)} />
      <div className={cn("pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-10 pb-9 pt-24 text-center", quiet)}>
        {photo.caption && <p className="truncate font-display text-[28px] font-bold leading-tight">{photo.caption}</p>}
        <p className="mt-1 text-[17px] font-medium text-white/75">{formatInTz(Date.parse(whenOf(photo)), tz, { month: "long", day: "numeric", year: "numeric" })}</p>
      </div>
      <div className={cn("absolute right-5 top-5 flex gap-3", quiet)}>
        {count > 1 && (
          <Round label={playing ? "Pause" : "Play"} onClick={() => setPlaying((v) => !v)}>
            {playing ? <Pause className="h-6 w-6 fill-current" /> : <Play className="h-6 w-6 fill-current" />}
          </Round>
        )}
        <Round label="Close" onClick={() => onClose(photo.id)}>
          <X className="h-7 w-7" />
        </Round>
      </div>
      {count > 1 && (
        <>
          <Round label="The one before" onClick={() => go(-1)} className={cn("absolute left-5 top-1/2 -mt-7", quiet)}>
            <ChevronLeft className="h-8 w-8" />
          </Round>
          <Round label="The next one" onClick={() => go(1)} className={cn("absolute right-5 top-1/2 -mt-7", quiet)}>
            <ChevronRight className="h-8 w-8" />
          </Round>
        </>
      )}
    </div>
  );
}

function Round({ label, onClick, className, children }: { label: string; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={cn("pressable grid h-14 w-14 place-items-center rounded-full bg-black/40 text-white", className)}>
      {children}
    </button>
  );
}
