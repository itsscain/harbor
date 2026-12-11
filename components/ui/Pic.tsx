"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { initials } from "@/lib/members";
import { cn } from "@/lib/cn";

// HARBOR'S PICTURES — the one way a picture gets on any Harbor screen (wall, phone, marketing).
//
// A family chooses a picture for a routine step, a chore, a meal, a kid's face… and Harbor shows
// its OWN drawing of it (the pen-kit library in components/kiosk/learn/art) — never the system's
// emoji font, which is a different, blurrier picture on every device and reads as unfinished.
// The choice is stored as the emoji it stands for, so old data and old walls keep working: that
// emoji is only ever a KEY. `Pic` turns the key into the drawing.
//
// The drawings are one big file (800+ pictures), fetched once, quietly, the first time a picture
// is needed. Until it arrives a picture's box is simply empty; a key nobody has drawn shows a
// quiet neutral mark (or the `fallback` it was given). Nothing ever falls back to an emoji.

export type PictureLibrary = {
  /** The drawing for a key, as an image URL — null if nobody has drawn it. */
  url: (key: string) => string | null;
  has: (key: string) => boolean;
  /** "apple" — a picture's plain name. */
  name: (key: string) => string;
  /** Every picture, by category: [key, name]. */
  all: () => { category: string; pictures: [string, string][] }[];
};

let lib: PictureLibrary | null = null;
let job: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Fetch the drawings (once). Safe to call any time, any number of times. */
export function loadPictures(): void {
  if (typeof window === "undefined") return;
  job ??= Promise.all([import("@/components/kiosk/learn/art"), import("@/components/kiosk/learn/art/pen")])
    .then(([art, pen]) => {
      const urls = new Map<string, string | null>();
      lib = {
        url: (key) => {
          const k = art.picKey(key);
          if (!urls.has(k)) {
            const drawn = art.picFor(k);
            urls.set(k, drawn ? pen.artUrl(drawn) : null);
          }
          return urls.get(k) ?? null;
        },
        has: art.hasPic,
        name: art.picName,
        all: () => Object.entries(art.CATEGORIES).map(([category, list]) => ({ category, pictures: list.map((d): [string, string] => [d[0], d[1]]) })),
      };
      for (const fn of listeners) fn();
    })
    .catch(() => {
      job = null; // offline before it was ever fetched — try again next time
    });
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  loadPictures();
  return () => {
    listeners.delete(fn);
  };
};
const current = () => lib;
const none = () => null;

/** The picture library, once it has arrived (null until then; asking for it fetches it). */
export function usePictures(): PictureLibrary | null {
  return useSyncExternalStore(subscribe, current, none);
}

/** The quiet mark for "no picture": neutral, in the color of the text around it. */
function NoPicture() {
  return (
    <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden>
      <circle cx="12" cy="12" r="9.5" fill="currentColor" opacity="0.12" />
      <circle cx="12" cy="12" r="3" fill="currentColor" opacity="0.36" />
    </svg>
  );
}

/** A picture, from its key. Size it with a class (`h-8 w-8`); it fills its box. */
export function Pic({
  e,
  className,
  fallback,
  title,
}: {
  /** The picture's key (the emoji it's stored as). */
  e: string | null | undefined;
  className?: string;
  /** Shown instead of the neutral mark when there's no drawing (an icon, say). */
  fallback?: ReactNode;
  /** Its name, when the picture carries meaning the words beside it don't. */
  title?: string;
}) {
  const pics = usePictures();
  const src = e && pics ? pics.url(e) : null;
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={title ?? ""} draggable={false} className={cn("step-pic", className)} />;
  }
  // (Still on its way: an empty box, so nothing jumps. No drawing: the quiet mark.)
  const waiting = !!e && !pics;
  return (
    <span className={cn("step-pic step-pic--none", className)} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {waiting ? null : (fallback ?? <NoPicture />)}
    </span>
  );
}

/** Hearts aren't faces: a grown-up left on the old default gets their initials. */
const NOT_A_FACE = /^(?:\u{2764}|[\u{1F499}-\u{1F49C}]|\u{1F90D}|\u{1F90E}|\u{1F5A4}|\u{1F9E1})/u;

/** What goes inside someone's circle when they have no photo: the character they chose (drawn),
 *  or their initials. `size` is the circle's diameter. */
export function Face({ avatar, name, size }: { avatar: string | null | undefined; name: string; size: number }) {
  const pics = usePictures();
  const key = avatar && !NOT_A_FACE.test(avatar) ? avatar : null;
  if (key && !pics) return null; // their character is on its way — no flash of a letter first
  const src = key && pics ? pics.url(key) : null;
  if (src) {
    const s = Math.round(size * 0.74);
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" draggable={false} className="max-w-none select-none" style={{ width: s, height: s }} />;
  }
  return <span style={{ fontSize: Math.max(11, Math.round(size * (initials(name).length > 1 ? 0.36 : 0.42))), lineHeight: 1 }}>{initials(name)}</span>;
}
