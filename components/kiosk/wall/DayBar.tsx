"use client";

import { memberTint } from "@/lib/kiosk/colors";

/** The little Harbor boat that marks "now" on every bar of time. */
export function NowBoat({ size = 34, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} width={size} height={size} aria-hidden>
      <path d="M20 5v21" stroke="var(--k-text)" strokeWidth="2" strokeLinecap="round" />
      <path d="M21.5 7c6 4 9.5 9.5 10 16.5h-10Z" fill="#fff" stroke="var(--k-text)" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M18.5 10c-4.5 3.5-7.5 8-8 13.5h8Z" fill="#f6c86b" stroke="var(--k-text)" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M6 27h28c-1.5 5-5 8-9 8H15c-4 0-7.5-3-9-8Z" fill="#18606f" stroke="var(--k-text)" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Where the boat is headed. Its light comes on when everyone's finished. */
export function NowLighthouse({ on, className }: { on: boolean; className?: string }) {
  return (
    <span className={className}>
      <span
        className="absolute left-1/2 top-[-18px] h-[62px] w-[62px] -translate-x-1/2 rounded-full transition-opacity duration-[2400ms]"
        style={{ background: "radial-gradient(circle, rgba(255, 206, 110, 0.75), transparent 68%)", opacity: on ? 1 : 0 }}
      />
      <svg viewBox="0 0 32 48" width={27} height={40} className="relative block">
        <path d="M11.5 18h9L24 45H8Z" fill="#fff" stroke="var(--k-text)" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M10.6 26h10.8l1 8H9.6Z" fill="#e2705c" />
        <rect x="11" y="10.5" width="10" height="7.5" rx="1.5" fill={on ? "#ffd877" : "#f6e3bd"} stroke="var(--k-text)" strokeWidth="1.6" style={{ transition: "fill 1.6s" }} />
        <path d="M9.5 10.5 16 4.5l6.5 6Z" fill="#18606f" stroke="var(--k-text)" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M6 45h20" stroke="var(--k-text)" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export type DaySpan = { key: string; start: number; end: number; color: string; soft?: boolean };

const hourLabel = (h: number) => (h === 12 ? "noon" : `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "a" : "p"}`);

/** The whole day as one bar of water, morning to night: a boat sails along it, behind it the
 *  day that's gone, ahead of it the day that's left, with everything planned floating on it.
 *  Time you can see — no reading needed. */
export function DayBar({ nowMin, spans }: { nowMin: number; spans: DaySpan[] }) {
  const first = Math.min(6 * 60, ...spans.map((s) => Math.floor(s.start / 60) * 60));
  const last = Math.max(22 * 60, ...spans.map((s) => Math.ceil(s.end / 60) * 60));
  const pos = (min: number) => Math.max(0, Math.min(100, ((min - first) / (last - first)) * 100));
  const at = pos(nowMin);
  const hours: number[] = [];
  for (let h = Math.ceil(first / 180) * 3; h * 60 <= last; h += 3) hours.push(h);
  return (
    <div className="relative h-[50px] select-none" aria-hidden>
      <div className="absolute inset-x-0 top-[13px] h-4 overflow-hidden rounded-full" style={{ background: "var(--k-tide-track)" }}>
        <div className="day-sea tide-left absolute inset-0" style={{ transform: `translate3d(${at}%, 0, 0)` }} />
        {spans.map((s) => (
          <span
            key={s.key}
            className="absolute inset-y-[3px] rounded-full"
            style={{
              left: `${pos(s.start)}%`,
              width: `max(10px, calc(${pos(s.end) - pos(s.start)}% - 2px))`,
              background: s.soft ? memberTint(s.color, 55) : s.color,
              opacity: s.end <= nowMin ? 0.32 : 1,
            }}
          />
        ))}
      </div>
      <div className="tide-left pointer-events-none absolute inset-x-0 top-0" style={{ transform: `translate3d(${at}%, 0, 0)` }}>
        <span className="absolute left-0 top-[-8px] -translate-x-1/2">
          <NowBoat size={34} className="boat-bob block" />
        </span>
      </div>
      {hours.map((h) => {
        const p = pos(h * 60);
        return (
          <span
            key={h}
            className="absolute top-[34px] text-[12px] font-semibold leading-none text-ksubtle"
            style={{ left: `${p}%`, transform: p < 2 ? undefined : p > 98 ? "translateX(-100%)" : "translateX(-50%)" }}
          >
            {hourLabel(h)}
          </span>
        );
      })}
    </div>
  );
}
