"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import { Archive, ArchiveRestore, ChevronRight, Star, Ticket, TicketCheck } from "lucide-react";
import type { KioskState, KioskChild } from "@/lib/kiosk/types";
import { SLIP_NEW } from "@/lib/kiosk/coach";
import { play, speak } from "@/lib/kiosk/feedback";
import { binWords, kidSlips } from "@/lib/slips";
import { Pressable } from "../Pressable";

const SEEN_KEY = "harbor.slipsSeen.v1";
const readSeen = (): string[] => {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};

const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"}`;
const stars = (n: number) => `${n} ${n === 1 ? "star" : "stars"}`;

/** The band on a kid's OWN screen that says where their slips stand, in one line, and opens
 *  their Slips page. It shows the next thing to do before anything else:
 *    something to make right → a thing in the bin (and when it's back) → a thing that's back →
 *    tonight's good day → today's slips, all made right.
 *  Nothing to say: nothing shown. A slip that just arrived is said once, softly, here and not
 *  across the kitchen: slips stay on the kid's own screen. */
export function SlipStrip({ state, child, now, tz, tone, sound, readAloud, haptics, i = 1, onOpen }: { state: KioskState; child: KioskChild; now: number; tz: string; tone: string; sound: boolean; readAloud: boolean; haptics: boolean; i?: number; onOpen: () => void }) {
  const k = kidSlips(state.snapshot.slips, state.snapshot.bin_items, child.id, child.settings, now, tz);
  const [fresh, setFresh] = useState(false);
  // A slip from the last half hour that this screen hasn't shown yet: say so once.
  const news = k.open.filter((s) => now - Date.parse(s.happened_at) < 30 * 60_000).map((s) => s.id).join(",");
  useEffect(() => {
    if (!news) return;
    const seen = readSeen();
    const unseen = news.split(",").filter((id) => !seen.includes(id));
    if (!unseen.length) return;
    try {
      window.sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen, ...unseen].slice(-80)));
    } catch {
      /* private mode: it is just said again next time */
    }
    play("pop", sound, 0.7);
    speak(SLIP_NEW, readAloud);
    const on = window.setTimeout(() => setFresh(true), 0);
    const off = window.setTimeout(() => setFresh(false), 6000);
    return () => {
      window.clearTimeout(on);
      window.clearTimeout(off);
    };
  }, [news, sound, readAloud]);

  let look: { icon: LucideIcon; color: string; title: string; sub: string } | null = null;
  const held = k.bin[0];
  if (k.open.length > 0) {
    look = {
      icon: Ticket,
      color: "#e0a33b",
      title: `${things(k.open.length)} to make right`,
      sub: held ? `${held.item.name} is in the bin${held.early ? ": back sooner when it's done" : ""}` : k.open.map((s) => s.label).join(" · "),
    };
  } else if (held) {
    const w = binWords(held, now, tz);
    look = { icon: Archive, color: "#e0a33b", title: k.bin.length > 1 ? `${things(k.bin.length)} in the bin` : `${held.item.name} is in the bin`, sub: w.back };
  } else if (k.back.length > 0) {
    look = { icon: ArchiveRestore, color: "var(--k-good)", title: k.back.length > 1 ? `${things(k.back.length)} are back` : `${k.back[0].name} is back`, sub: "Ask a grown-up for it." };
  } else if (k.goodDay.landed && (k.goodDay.stars > 0 || k.today.count > 0)) {
    look = { icon: Star, color: "var(--k-beacon)", title: "A good day", sub: k.goodDay.stars > 0 ? `+${stars(k.goodDay.stars)}` : "Well done today." };
  } else if (k.today.count > 0) {
    look = { icon: TicketCheck, color: tone, title: k.today.count === 1 ? "1 slip today, made right" : `${k.today.count} slips today, all made right`, sub: "Thank you for fixing it." };
  }
  if (!look) return null;
  const Icon = look.icon;
  return (
    <Pressable haptics={haptics} fx="navigate-in" sound={sound} onClick={onOpen} className="kid-strip slip-strip tide-in" data-new={fresh || undefined} data-tour="kid-slips" style={{ "--strip": look.color, "--i": i } as CSSProperties} aria-label={`${look.title}. ${look.sub}. Open my slips.`}>
      <span className="kid-strip__icon">
        <Icon className="h-6 w-6" strokeWidth={2.2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-bold leading-snug text-ktext">{look.title}</span>
        <span className="block truncate text-[14px] font-medium text-kmute">{look.sub}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-kmute" aria-hidden />
    </Pressable>
  );
}
