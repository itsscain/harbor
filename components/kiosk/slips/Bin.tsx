"use client";

import type { CSSProperties } from "react";
import { ArrowRight, Check } from "lucide-react";
import { binLeftShare, binWords, type BinItem, type BinStatus } from "@/lib/slips";
import { BIN_BACK, BIN_IN, BIN_SOONER } from "@/lib/kiosk/coach";
import { StepPic } from "../StepPic";
import { Ring } from "../fx/Ring";

/** The bin, drawn: a crate a kid's thing waits in, sitting behind its front edge. Each thing
 *  under it says exactly when it comes back, and the way to get it sooner when there is one.
 *  The ring round a thing drains as its time passes. Nothing here counts seconds. */
export function Bin({
  held,
  back,
  now,
  tz,
  tone,
  onSay,
}: {
  held: BinStatus[];
  back: BinItem[];
  now: number;
  tz: string;
  tone: string;
  /** Say a line (the row was tapped). */
  onSay: (first: string, then?: string) => void;
}) {
  if (!held.length && !back.length) return null;
  return (
    <section className="bin-card tide-in" style={{ "--i": 2, "--tone": tone } as CSSProperties} aria-label="The bin">
      <div className="bin-card__top">
        <div className="min-w-0">
          <h3 className="slips__h !px-0">The bin</h3>
          <p className="mt-0.5 text-[15px] font-medium leading-snug text-kmute">{held.length > 0 ? "Waiting here until it's time." : "Nothing is waiting in it."}</p>
        </div>
        <BinDrawing things={held.map((s) => s.item.emoji)} />
      </div>
      <ul className="bin-card__list">
        {held.map((s) => {
          const w = binWords(s, now, tz);
          return (
            <li key={s.item.id}>
              <button type="button" className="bin-row kiosk-tap" onClick={() => onSay(BIN_IN, s.early ? BIN_SOONER : undefined)} aria-label={`${s.item.name} is in the bin. ${w.back}.${w.sooner ? ` ${w.sooner}.` : ""}`}>
                <Ring value={binLeftShare(s.item, now)} size={62} stroke={5} color={tone} track="rgba(255,255,255,.1)" className="bin-row__ring">
                  <StepPic e={s.item.emoji ?? "📦"} className="h-8 w-8 text-[26px]" />
                </Ring>
                <span className="min-w-0 flex-1">
                  <span className="bin-row__name">{s.item.name}</span>
                  <span className="bin-row__back">{w.back}</span>
                  {w.sooner && (
                    <span className="bin-row__sooner">
                      <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.6} aria-hidden /> {w.sooner}
                    </span>
                  )}
                  {s.item.reason && <span className="bin-row__why">{s.item.reason}</span>}
                </span>
              </button>
            </li>
          );
        })}
        {back.map((b) => (
          <li key={b.id}>
            <button type="button" className="bin-row bin-row--back kiosk-tap" onClick={() => onSay(BIN_BACK)} aria-label={`${b.name} is back.`}>
              <span className="bin-row__check">
                <Check className="h-6 w-6" strokeWidth={3} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="bin-row__name">{b.name} is back</span>
                <span className="bin-row__back">Ask a grown-up for it.</span>
              </span>
              <StepPic e={b.emoji ?? "📦"} className="h-9 w-9 shrink-0 text-[30px]" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A crate, front-on, with up to three things showing over its edge. */
export function BinDrawing({ things, className }: { things: (string | null)[]; className?: string }) {
  const shown = things.slice(0, 3);
  return (
    <span className={`bin${className ? ` ${className}` : ""}`} aria-hidden>
      <svg className="bin__back" viewBox="0 0 240 150" preserveAspectRatio="none">
        <path d="M20 46 Q20 36 30 36 H210 Q220 36 220 46 V64 H20 Z" />
      </svg>
      <span className="bin__things">
        {shown.map((e, i) => (
          <span key={i} className="bin__thing" style={{ "--i": i, "--tilt": `${[-7, 5, -3][i]}deg` } as CSSProperties}>
            <StepPic e={e ?? "📦"} />
          </span>
        ))}
      </span>
      <svg className="bin__front" viewBox="0 0 240 150" preserveAspectRatio="none">
        <path className="bin__panel" d="M14 52 H226 L212 138 Q211 146 203 146 H37 Q29 146 28 138 Z" />
        <path className="bin__slat" d="M19 82 H221 M24 112 H216" />
        <rect className="bin__grip" x="96" y="62" width="48" height="13" rx="6.5" />
        <path className="bin__rim" d="M14 52 H226" />
      </svg>
    </span>
  );
}
