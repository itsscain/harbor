"use client";

import { useEffect, useState } from "react";

// A routine step's picture. The family picks an emoji; the wall shows Harbor's own drawing of it
// (the 800+ pictures made for Harbor Learn), because an emoji blown up to 150px is a blurry
// bitmap and looks different on every tablet. The drawings are a big file, so they're fetched
// quietly after the wall is up; until then — or for an emoji nobody has drawn — the emoji itself
// stands in.

type Art = { picFor: (e: string) => string | null };
let art: Art | null = null;
let job: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  job ??= Promise.all([import("./learn/art"), import("./learn/art/pen")])
    .then(([a, pen]) => {
      art = {
        picFor: (e) => {
          const pic = a.picFor(e);
          return pic ? pen.artUrl(pic) : null;
        },
      };
      for (const fn of listeners) fn();
    })
    .catch(() => {
      job = null; // offline before it was ever fetched — try again next time
    });
}

/** The picture for a step's emoji. Sizes itself to its box (`.step-pic` in globals.css). */
export function StepPic({ e, className }: { e: string | null | undefined; className?: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (art) return;
    const fn = () => tick((n) => n + 1);
    listeners.add(fn);
    load();
    return () => {
      listeners.delete(fn);
    };
  }, []);
  const emoji = e || "⭐";
  const src = art?.picFor(emoji) ?? null;
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" draggable={false} className={`step-pic ${className ?? ""}`} />
  ) : (
    <span className={`step-pic step-pic--emoji ${className ?? ""}`} aria-hidden>
      {emoji}
    </span>
  );
}
