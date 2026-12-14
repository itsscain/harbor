"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { LATEST } from "@/lib/whats-new";

const KEY = "harbor-news-seen";

/** One slim line on Today the first time the app is opened after something a family would
 *  notice changed (lib/whats-new.ts). Opening it or closing it is the last it's seen; it's kept
 *  on this phone, so each grown-up gets it once. */
export function NewsNote() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      // (Read after mount: the phone's storage isn't there while the page is drawn on the server.)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(KEY) !== LATEST.id) setShow(true);
    } catch {
      /* private mode: no note */
    }
  }, []);
  const seen = () => {
    try {
      localStorage.setItem(KEY, LATEST.id);
    } catch {
      /* private mode */
    }
    setShow(false);
  };
  if (!show) return null;
  return (
    <div className="row-settle mb-4 flex items-center gap-1 rounded-2xl border border-accent/30 bg-accent/[0.07] pl-3.5 pr-1">
      <Link href="/app/whats-new" onClick={seen} className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 py-2">
        <Sparkles className="h-[18px] w-[18px] shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-bold uppercase leading-none tracking-[0.06em] text-accent">New in Harbor</span>
          <span className="mt-1 block truncate text-[15px] font-semibold leading-tight text-fg">{LATEST.headline}</span>
        </span>
      </Link>
      <button type="button" onClick={seen} aria-label="Hide what's new" className="tap grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg-muted transition hover:bg-surface-2 hover:text-fg">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
