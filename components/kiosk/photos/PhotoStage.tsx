"use client";

import { useState, type CSSProperties } from "react";
import { cn } from "@/lib/cn";

type Layer = { id: string; src: string; on: boolean; whole: boolean };

/** Showing less of a photo than this is cropping it too hard (a tall one on a wide wall)… */
const LEAST_SHOWN = 0.62;
/** …and a `whole` photo only fills the screen when hardly anything is lost (no slivers of border). */
const LEAST_WHOLE = 0.9;

/** One family photo, filling its space. When it changes, the next one fades in over the last (two
 *  at most are ever up) and drifts almost too slowly to notice. A photo that would lose too much
 *  by filling the screen is shown whole instead, on a soft blur of itself. */
export function PhotoStage({
  id,
  src,
  whole = false,
  drift = false,
  fade = 2.2,
  alt = "",
  onBroken,
  className,
  style,
}: {
  id: string;
  src: string | null | undefined;
  /** Don't crop it (the viewer). */
  whole?: boolean;
  drift?: boolean;
  /** How long one photo takes to become the next, in seconds. */
  fade?: number;
  alt?: string;
  onBroken?: (id: string) => void;
  className?: string;
  style?: CSSProperties;
}) {
  // The first one is simply there; the ones after it fade in as soon as they're ready.
  const [layers, setLayers] = useState<Layer[]>(() => (src ? [{ id, src, on: true, whole }] : []));
  const top = layers[layers.length - 1];
  if (src && top?.id !== id) {
    const had = layers.find((l) => l.id === id);
    setLayers([...layers.filter((l) => l.on && l.id !== id).slice(-1), had ?? { id, src, on: false, whole }]);
  } else if (src && top && top.src !== src) {
    setLayers(layers.map((l) => (l.id === id ? { ...l, src } : l))); // the sharp copy of the same photo
  }

  const loaded = (key: string, img: HTMLImageElement) => {
    const box = img.parentElement;
    const photo = img.naturalWidth / Math.max(1, img.naturalHeight);
    const screen = box ? box.clientWidth / Math.max(1, box.clientHeight) : photo;
    const shown = Math.min(photo / screen, screen / photo);
    setLayers((ls) => ls.map((l) => (l.id === key ? { ...l, on: true, whole: shown < (whole ? LEAST_WHOLE : LEAST_SHOWN) } : l)));
  };

  return (
    <div className={cn("photo-stage", className)} style={{ ...style, "--fade": `${fade}s` } as CSSProperties}>
      {layers.map((l, n) => (
        <div
          key={l.id}
          className="photo-stage__layer"
          data-on={l.on || undefined}
          onTransitionEnd={(e) => {
            if (e.target === e.currentTarget && n === layers.length - 1 && l.on) setLayers((ls) => ls.slice(-1));
          }}
        >
          {l.whole && <span className="photo-stage__blur" style={{ backgroundImage: `url("${l.src}")` }} />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={l.src}
            alt={l.id === id ? alt : ""}
            draggable={false}
            data-whole={l.whole || undefined}
            className={drift ? "photo-stage__drift" : undefined}
            style={{ "--way": l.id.charCodeAt(l.id.length - 1) % 2 ? 1 : -1 } as CSSProperties}
            onLoad={(e) => loaded(l.id, e.currentTarget)}
            onError={() => onBroken?.(l.id)}
          />
        </div>
      ))}
    </div>
  );
}
